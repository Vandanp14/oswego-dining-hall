// Web app entry and google.script.run endpoints. Public names are the only client-callable surface;
// everything else ends in "_". Responses carry menu data only — never properties or ids.

const ITEM_FIELDS_ = ['itemOid', 'itemName', 'courseName', 'categoryName', 'servingText', 'caloriesKcal', 'proteinG',
  'totalCarbsG', 'fiberG', 'netCarbsG', 'fatG', 'sugarG', 'sodiumMg', 'ingredientsRaw', 'beefStatus', 'beefReason',
  'nutritionStatus', 'ingredientStatus', 'status'];

function pick_(o, fields) { const r = {}; fields.forEach(f => { r[f] = o[f] === undefined ? null : o[f]; }); return r; }

function apiBootstrapImpl_(store, now) {
  const today = serviceDate(now.iso, now.minutes);
  const runs = store.load('Runs').filter(r => r.menuDate === today);
  const mealsByHall = {};
  CONFIG.units.forEach(u => { mealsByHall[u.unitOid] = []; });
  const order = Object.keys(CONFIG.mealEnds);
  runs.sort((a, b) => order.indexOf(a.mealName) - order.indexOf(b.mealName)).forEach(r => {
    if (mealsByHall[r.unitOid] && mealsByHall[r.unitOid].indexOf(r.mealName) === -1) mealsByHall[r.unitOid].push(r.mealName);
  });
  const allRuns = store.load('Runs');
  const dates = Array.from(new Set(allRuns.map(r => r.menuDate))).filter(d => d >= today).sort();
  const mealsByDate = {};
  allRuns.filter(r => r.menuDate >= today).sort((a, b) => order.indexOf(a.mealName) - order.indexOf(b.mealName)).forEach(r => {
    const d = mealsByDate[r.menuDate] = mealsByDate[r.menuDate] || {};
    const list = d[r.unitOid] = d[r.unitOid] || [];
    if (list.indexOf(r.mealName) === -1) list.push(r.mealName);
  });
  const updated = store.load('Runs').reduce((m, r) => Math.max(m, Number(r.updatedAt) || 0), 0);
  return {
    serviceDate: today, minutes: now.minutes, dates, mealEnds: CONFIG.mealEnds, rollover: CONFIG.serviceDayRolloverMinutes,
    halls: CONFIG.units.map(u => ({ unitOid: u.unitOid, hallName: u.hallName.replace(' Dining Hall', '') })),
    mealsByHall, mealsByDate, goals: goalsFrom_(store), defaults: CONFIG.goals, updatedAt: updated || null,
  };
}

function apiMealImpl_(store, menuDate, unitOid, mealName) {
  const scopeKey = [menuDate, unitOid, mealName].join('|');
  const goals = goalsFrom_(store);
  const rows = liveRows_(store, scopeKey);
  const run = store.load('Runs').find(r => r.scopeKey === scopeKey);
  const chefRow = store.load('ChefPicks').find(c => c.scopeKey === scopeKey);
  const picks = rankItems(rows.filter(r => r.status === 'ok'), goals)
    .map(r => Object.assign(pick_(r, ITEM_FIELDS_), { score: r.score, reasons: r.reasons, rank: r.rank }));
  return {
    menuDate, unitOid, mealName,
    picks,
    all: rows.map(r => pick_(r, ITEM_FIELDS_)).sort((a, b) => String(a.itemName).localeCompare(String(b.itemName))),
    chef: chefRow ? {
      mode: chefRow.mode, title: chefRow.title, status: chefRow.status, error: chefRow.status === 'error' ? 'The Chef couldn’t plan this meal yet. It will retry.' : '', generatedAt: chefRow.generatedAt,
      items: JSON.parse(chefRow.itemsJson || '[]'), totals: JSON.parse(chefRow.totalsJson || '{}'),
    } : null,
    coverage: {
      scraped: !!run, complete: !!(run && run.complete === true), discovered: run ? Number(run.discovered) || 0 : 0,
      nutritionOk: run ? Number(run.nutritionOk) || 0 : 0, ingredientsOk: run ? Number(run.ingredientsOk) || 0 : 0,
      updatedAt: run ? run.updatedAt : null,
    },
  };
}

function apiRedoChefImpl_(store, menuDate, unitOid, mealName, deps) {
  const cfg = CONFIG.chef;
  const scopeKey = [menuDate, unitOid, mealName].join('|');
  const run = store.load('Runs').find(r => r.scopeKey === scopeKey);
  if (!run || run.complete !== true) return { error: 'No menu loaded for that meal yet.' };
  const gate = store.withLock(() => {
    const prev = store.load('ChefPicks').find(c => c.scopeKey === scopeKey);
    const wait = prev ? Number(prev.manualAt || 0) + cfg.redoCooldownMs - deps.nowMs : 0;
    if (wait > 0) return { error: 'Try again in ' + Math.ceil(wait / 1000) + 's' };
    const count = store.getProp('REDO_DAY') === deps.today ? Number(store.getProp('REDO_COUNT') || 0) : 0;
    if (count >= cfg.redoDailyCap) return { error: 'Daily Chef limit reached. Try again tomorrow.' };
    store.setProp('REDO_DAY', deps.today);
    store.setProp('REDO_COUNT', count + 1);
    return null;
  });
  if (gate) return gate;
  const rec = generateChef_(store, scopeKey, Object.assign({}, deps, { manual: true }));
  return rec.status === 'error' ? { error: 'Chef is busy right now. Your last plate is kept.' } : apiMealImpl_(store, menuDate, unitOid, mealName);
}

function apiSavePrioritiesImpl_(store, goals) {
  const out = {};
  Object.keys(CONFIG.goals).forEach(k => {
    const v = Number(goals && goals[k]);
    if (!isFinite(v) || v <= 0 || v > CONFIG.goalLimits[k]) throw new Error('Invalid ' + k);
    out[k] = Math.round(v);
  });
  const before = goalsFrom_(store);
  store.setProp('GOALS', JSON.stringify(out));
  if (Object.keys(out).some(k => Number(before[k]) !== out[k])) store.setProp('GOALS_VERSION', Number(goalsVersion_(store)) + 1);
  return out;
}

// ---- Client-callable surface (google.script.run) ----

function doGet(e) {
  if (e && e.parameter && e.parameter.health === '1') {
    const runs = openStore_().load('Runs');
    const summary = runs.map(r => pick_(r, ['scopeKey', 'hallName', 'complete', 'discovered', 'nutritionOk', 'ingredientsOk', 'beef', 'clear', 'unknown', 'errors', 'updatedAt']));
    const chefs = openStore_().load('ChefPicks').map(c => pick_(c, ['scopeKey', 'mode', 'status', 'model', 'failCount']));
    const queue = openStore_().load('ScrapeQueue');
    const states = {};
    queue.forEach(j => { states[j.state] = (states[j.state] || 0) + 1; });
    return ContentService.createTextOutput(JSON.stringify({ queue: states, runs: summary, chef: chefs })).setMimeType(ContentService.MimeType.JSON);
  }
  const tpl = HtmlService.createTemplateFromFile('Index');
  let snap = null;
  try { snap = currentSnapshot_(); } catch (err) { console.log('snapshot read failed: ' + err.message); }
  tpl.snapJson = snapshotScriptJson_(snap);
  const out = tpl.evaluate()
    .setTitle('Food Advisor')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
  const fav = props_().getProperty('FAVICON_URL');
  if (fav) { try { out.setFaviconUrl(fav); } catch (err) { console.log('favicon rejected: ' + err.message); } }
  return out;
}

function apiBootstrap() { return apiBootstrapImpl_(openStore_(), nyNow_()); }
// Read-only for visitors: on a miss, build in memory without saving (the worker persists snapshots).
function apiSnapshot() { return currentSnapshot_() || buildSnapshot_(openStore_(), nyNow_()); }
function apiMeal(menuDate, unitOid, mealName) {
  const store = openStore_();
  const args = [String(menuDate), String(unitOid), String(mealName)];
  const scopeKey = args.join('|');
  const run = store.load('Runs').find(r => r.scopeKey === scopeKey);
  if (!run || run.complete !== true) return apiMealImpl_(store, args[0], args[1], args[2]);
  const chef = store.load('ChefPicks').find(c => c.scopeKey === scopeKey) || {};
  const key = ['meal', scopeKey, run.updatedAt, chef.generatedAt || 0, chef.nextTryAt || 0, goalsVersion_(store)].join('|').slice(0, 240);
  return cachedJson_(key, 6 * 3600, () => apiMealImpl_(store, args[0], args[1], args[2]));
}
function apiSavePriorities(goals) {
  const store = openStore_();
  const saved = apiSavePrioritiesImpl_(store, goals);
  // Persist at most once a minute; otherwise return an in-memory build.
  const persist = acquireLease_(store, Date.now(), 60 * 1000, 'SNAPSHOT_SAVE_LEASE');
  return { goals: saved, snapshot: persist ? rebuildSnapshot_(store) : buildSnapshot_(store, nyNow_()) };
}
function apiRedoChef(menuDate, unitOid, mealName) {
  const store = openStore_();
  const r = apiRedoChefImpl_(store, String(menuDate), String(unitOid), String(mealName),
    { httpFn: gasHttp_, apiKey: props_().getProperty('GEMINI_API_KEY'), nowMs: Date.now(), today: nyNow_().iso });
  if (!r.error) rebuildSnapshot_(store);
  return r;
}
