// Setup, triggers and scheduled work. Editor-only functions check the owner; trigger handlers check
// that the call came from one of this project's triggers, because anonymous web-app visitors can call
// any public function through google.script.run.

function requireOwner_() {
  const active = Session.getActiveUser().getEmail();
  if (!active || active !== Session.getEffectiveUser().getEmail()) throw new Error('Owner only');
}

function requireTrigger_(e) {
  const ok = e && e.triggerUid && ScriptApp.getProjectTriggers().some(t => t.getUniqueId() === String(e.triggerUid));
  if (!ok) throw new Error('Trigger only');
}

// Uploads the favicon with the Drive REST API so only the drive.file scope is needed, then shares it by link.
function uploadFavicon_() {
  const auth = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  const create = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=media', {
    method: 'post', contentType: 'image/png', payload: Utilities.base64Decode(FAVICON_PNG_B64_), headers: auth, muteHttpExceptions: true,
  });
  if (create.getResponseCode() !== 200) throw new Error('upload ' + create.getResponseCode());
  const id = JSON.parse(create.getContentText()).id;
  UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id, {
    method: 'patch', contentType: 'application/json', payload: JSON.stringify({ name: 'food-advisor-favicon.png' }), headers: auth, muteHttpExceptions: true,
  });
  const share = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/permissions', {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ role: 'reader', type: 'anyone' }), headers: auth, muteHttpExceptions: true,
  });
  if (share.getResponseCode() !== 200) throw new Error('share ' + share.getResponseCode());
  return 'https://drive.google.com/uc?export=view&id=' + id + '&format=png';
}

const HANDLERS_ = ['startDailySync', 'firstSync', 'worker', 'workerKick', 'runDaily', 'continueBatch'];

function deleteTriggers_() {
  ScriptApp.getProjectTriggers().filter(t => HANDLERS_.indexOf(t.getHandlerFunction()) !== -1).forEach(t => ScriptApp.deleteTrigger(t));
}

// Idempotent: reuses SPREADSHEET_ID, backs up the prototype MenuData sheet, creates missing sheets.
function setup() {
  requireOwner_();
  const props = props_();
  let id = props.getProperty('SPREADSHEET_ID');
  if (!id) {
    id = SpreadsheetApp.create('Oswego Food Advisor Data').getId();
    props.setProperty('SPREADSHEET_ID', id);
  }
  const ss = SpreadsheetApp.openById(id);
  const old = ss.getSheetByName('MenuData');
  if (old && String(old.getRange(1, 1).getValue()) !== 'recordKey') {
    const backup = ss.getSheetByName('MenuData_v1_backup');
    if (backup) ss.deleteSheet(old); else old.setName('MenuData_v1_backup');
  }
  const oldLog = ss.getSheetByName('RunLog');
  if (oldLog && String(oldLog.getRange(1, 1).getValue()) !== 'at') oldLog.setName('RunLog_v1_backup');
  const snapSheet = ss.getSheetByName('Snapshot');
  if (snapSheet) ss.deleteSheet(snapSheet);
  Object.keys(SHEET_HEADERS).forEach(sheet_);
  if (!props.getProperty('FAVICON_URL')) {
    try { props.setProperty('FAVICON_URL', uploadFavicon_()); } catch (err) { console.log('Favicon skipped: ' + err.message); }
  }
  console.log('Setup done. Sheet: ' + ss.getUrl() + '. GEMINI_API_KEY set: ' + !!props.getProperty('GEMINI_API_KEY'));
}

function enableDailySync() {
  requireOwner_();
  deleteTriggers_();
  ScriptApp.newTrigger('startDailySync').timeBased().atHour(4).nearMinute(0).everyDays(1).inTimezone(CONFIG.timeZone).create();
  ScriptApp.newTrigger('worker').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('firstSync').timeBased().after(60 * 1000).create();
  console.log('Daily sync at 04:00 ET, worker every 5 min. First sync starts in about a minute.');
}

function disableSync() {
  requireOwner_();
  deleteTriggers_();
  console.log('All sync triggers removed.');
}

function startDailySync(e) {
  requireTrigger_(e);
  dailySync_();
}

// One-off kick created by enableDailySync; removes its own trigger after running.
function firstSync(e) {
  requireTrigger_(e);
  ScriptApp.getProjectTriggers().filter(t => t.getUniqueId() === String(e.triggerUid)).forEach(t => ScriptApp.deleteTrigger(t));
  dailySync_();
}

function dailySync_() {
  const now = nyNow_();
  const store = openStore_();
  const today = serviceDate(now.iso, now.minutes);
  const clock = { now: () => Date.now() };
  const last = addDaysISO(today, CONFIG.syncDays - 1);
  // Prune first: it needs no fetches, so it still runs when the UrlFetch quota is spent.
  withLease_(store, clock, 2 * 60 * 1000, 6 * 60 * 1000, ms => Utilities.sleep(ms),
    () => pruneStore_(store, addDaysISO(today, -CONFIG.retentionDays), now.ms - 3 * 86400000, last));
  let n;
  try {
    try { refreshHours_(store, createNnClient(gasHttp_), now.ms); } catch (err) { logRun_('warn', 'Hours refresh: ' + err.message); }
    n = enqueueSync_(store, createNnClient(gasHttp_), today, now.ms, null, { clock, toISO: last, leaseWaitMs: 6 * 60 * 1000, sleepFn: ms => Utilities.sleep(ms) });
  } finally {
    flushFetches_(store);
  }
  logRun_('info', 'Daily sync queued ' + n + ' menus from ' + today + ' to ' + last);
  const log = store.load('RunLog');
  if (log.length > 500) store.save('RunLog', log.slice(-500));
  warmCaches_(store);
  scheduleKick_();
}

// One-off follow-up run about a minute out, so a backlog is worked continuously instead of every 5 minutes.
function scheduleKick_() {
  const kicks = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'workerKick');
  if (kicks.length) return;
  ScriptApp.newTrigger('workerKick').timeBased().after(60 * 1000).create();
}

function worker(e) {
  requireTrigger_(e);
  runWorker_();
}

function workerKick(e) {
  requireTrigger_(e);
  ScriptApp.getProjectTriggers().filter(t => t.getUniqueId() === String(e.triggerUid)).forEach(t => ScriptApp.deleteTrigger(t));
  runWorker_();
}

function runWorker_() {
  const started = Date.now();
  const clock = { now: () => Date.now() };
  const store = openStore_();
  let remaining = 0;
  try {
    const now = nyNow_();
    if (scrapeAllowed_(store, now.iso)) {
      // Hours change for breaks; re-read them every few hours, not just at the morning sync.
      let hoursNew = false;
      if (hoursStale_(store, Date.now(), CONFIG.hoursMaxAgeMs)) {
        try { hoursNew = refreshHours_(store, createNnClient(gasHttp_), Date.now()); } catch (err) { logRun_('warn', 'Hours refresh: ' + err.message); }
      }
      const r = workQueue_(store, createNnClient(gasHttp_), clock, 4 * 60 * 1000, { today: serviceDate(now.iso, now.minutes) });
      remaining = r.remaining;
      if (hoursNew || r.mealsCompleted.length || !CacheService.getScriptCache().get('warmed')) warmCaches_(store);
      if (r.processed) logRun_('info', 'Worker processed ' + r.processed + ', remaining ' + r.remaining + ', meals done ' + r.mealsCompleted.length);
    } else if (store.getProp('FETCH_PAUSED_DAY') !== now.iso) {
      store.setProp('FETCH_PAUSED_DAY', now.iso);
      logRun_('warn', 'Scrape paused: daily fetch budget reached (' + fetchesToday_(store, now.iso) + ' fetches)');
    }
  } catch (err) {
    logRun_('error', 'Worker scrape: ' + err.message);
  }
  flushFetches_(store);
  if (remaining > 0) scheduleKick_();
  const key = props_().getProperty('GEMINI_API_KEY');
  const left = 5.3 * 60 * 1000 - (Date.now() - started);
  if (!key || left < 20000 || !acquireLease_(store, Date.now(), left + 30000, 'CHEF_LEASE')) return;
  try {
    const n = chefTick_(store, { httpFn: gasHttp_, apiKey: key }, clock, left - 15000, ms => Utilities.sleep(ms));
    if (n) { logRun_('info', 'Chef planned ' + n + ' meals'); warmCaches_(store); }
  } catch (err) {
    logRun_('error', 'Worker chef: ' + err.message);
  } finally {
    flushFetches_(store);
    releaseLease_(store, 'CHEF_LEASE');
  }
}

// Owner tool: wipes scraped data (not settings or backups), rebuilds clean sheets, and starts a fresh sync.
function resetData() {
  requireOwner_();
  const ss = spreadsheet_();
  const snapSheet = ss.getSheetByName('Snapshot');
  if (snapSheet) ss.deleteSheet(snapSheet);
  ['MenuData', 'ScrapeQueue', 'Labels', 'Runs', 'ChefPicks', 'RunLog'].forEach(name => {
    const old = ss.getSheetByName(name);
    if (old) ss.deleteSheet(old);
    sheet_(name);
  });
  const blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);
  ['WORKER_LEASE', 'CHEF_LEASE'].forEach(k => props_().deleteProperty(k));
  CacheService.getScriptCache().removeAll([]);
  ScriptApp.getProjectTriggers().filter(t => ['firstSync', 'workerKick'].indexOf(t.getHandlerFunction()) !== -1).forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('firstSync').timeBased().after(60 * 1000).create();
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'worker')) enableDailySync();
  console.log('Data reset. Fresh sync starts in about a minute: ' + ss.getUrl());
}
