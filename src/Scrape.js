// Scrape orchestration over a store ({load, save, withLock, getProp, setProp}) and an NnClient.
// One worker at a time holds a lease, loads the tables once, works in memory and checkpoints.
// Menu jobs discover course/item occurrences; item jobs fetch labels. Latest complete scrape wins.

const LEASE_KEY_ = 'WORKER_LEASE';

function scopeKeyOf_(menuDate, unitOid, mealName) { return [menuDate, unitOid, mealName].join('|'); }

function acquireLease_(store, nowMs, ttlMs, key) {
  const k = key || LEASE_KEY_;
  return store.withLock(() => {
    if (Number(store.getProp(k) || 0) > nowMs) return false;
    store.setProp(k, nowMs + ttlMs);
    return true;
  });
}

function releaseLease_(store, key) { store.withLock(() => store.setProp(key || LEASE_KEY_, 0)); }

// Waits up to waitMs for the lease, then runs fn while holding it.
function withLease_(store, clock, ttlMs, waitMs, sleepFn, fn) {
  const deadline = clock.now() + (waitMs || 0);
  while (!acquireLease_(store, clock.now(), ttlMs)) {
    if (clock.now() >= deadline || !sleepFn) return { skipped: true };
    sleepFn(15000);
  }
  try { return fn(); } finally { releaseLease_(store); }
}

// Menu jobs for every listed menu dated fromISO through toISO (no upper bound when toISO is omitted).
function planSync(client, fromISO, units, toISO) {
  const jobs = [];
  client.start();
  (units || CONFIG.units).forEach(u => {
    const unit = client.selectUnit(u.unitOid);
    const hallName = unit.hallName || u.hallName;
    unit.menus.filter(m => m.menuDate >= fromISO && (!toISO || m.menuDate <= toISO)).forEach(m => jobs.push({
      jobKey: 'menu|' + m.menuOid, kind: 'menu', contextKey: 'menu|' + m.menuOid, state: 'pending', attempts: 0,
      lastAttempt: 0, lastError: '', unitOid: u.unitOid, hallName, menuDate: m.menuDate, mealName: m.mealName,
      menuOid: m.menuOid, scopeKey: scopeKeyOf_(m.menuDate, u.unitOid, m.mealName),
    }));
  });
  return jobs;
}

// opts: {leaseWaitMs, sleepFn, clock, toISO}
function enqueueSync_(store, client, fromISO, nowMs, units, opts) {
  const o = opts || {};
  const menuJobs = planSync(client, fromISO, units, o.toISO);
  const clock = o.clock || { now: () => nowMs };
  const r = withLease_(store, clock, 5 * 60 * 1000, o.leaseWaitMs === undefined ? 6 * 60 * 1000 : o.leaseWaitMs, o.sleepFn, () => {
    const queue = store.load('ScrapeQueue').filter(j => !(j.state === 'done' && j.menuDate < fromISO));
    store.save('ScrapeQueue', mergeJobs(queue, menuJobs));
    return { queued: menuJobs.length };
  });
  return r.skipped ? 0 : r.queued;
}

function runMenuJob_(job, client) {
  client.start();
  client.selectUnit(job.unitOid);
  const sel = client.selectMenu(job.menuOid);
  const groups = sel.kind === 'items'
    ? [{ courseOid: '', courseName: null, items: sel.items }]
    : sel.courses.map(c => ({ courseOid: c.courseOid, courseName: c.courseName, items: client.selectCourse(c.courseOid) }));
  const occurrences = [];
  const itemJobs = [];
  groups.forEach((gp, gi) => gp.items.forEach(it => {
    const recordKey = [job.menuDate, job.unitOid, job.menuOid, gp.courseOid, it.itemOid].join('|');
    occurrences.push({
      recordKey, scopeKey: job.scopeKey, menuDate: job.menuDate, hallName: job.hallName, unitOid: job.unitOid,
      mealName: job.mealName, menuOid: job.menuOid, courseOid: gp.courseOid, courseName: gp.courseName, courseIndex: gi,
      categoryName: it.categoryName || gp.courseName, itemOid: it.itemOid, itemName: it.itemName, servingUnit: it.servingUnit,
      traitsJson: Array.isArray(it.traits) ? JSON.stringify(splitTraits(it.traits)) : '', traitsVersion: CONFIG.traitsVersion,
    });
    itemJobs.push({
      jobKey: 'item|' + recordKey, kind: 'item', contextKey: [job.unitOid, job.menuOid, gp.courseOid].join('|'),
      state: 'pending', attempts: 0, lastAttempt: 0, lastError: '', unitOid: job.unitOid, menuOid: job.menuOid,
      courseOid: gp.courseOid, itemOid: it.itemOid, itemName: it.itemName, recordKey, scopeKey: job.scopeKey, menuDate: job.menuDate,
    });
  }));
  return { occurrences, itemJobs };
}

function labelRecord_(job, l, nowMs) {
  const beef = classifyBeef({ itemName: job.itemName, ingredientsRaw: l.ingredientsRaw, ingredientStatus: l.ingredientStatus });
  const net = l.totalCarbsG === null || l.fiberG === null ? null : Math.max(0, l.totalCarbsG - l.fiberG);
  return {
    servingText: l.servingText, caloriesKcal: l.caloriesKcal, proteinG: l.proteinG, totalCarbsG: l.totalCarbsG,
    fiberG: l.fiberG, netCarbsG: net, fatG: l.fatG, sugarG: l.sugarG, sodiumMg: l.sodiumMg,
    ingredientsRaw: l.ingredientsRaw, beefStatus: beef.beefStatus, beefReason: beef.beefReason,
    nutritionStatus: l.nutritionStatus, ingredientStatus: l.ingredientStatus, notes: (l.notes || []).join(','),
    status: 'ok', scrapedAt: nowMs, lastError: '', parserVersion: CONFIG.parserVersion + BEEF_RULES_VERSION,
  };
}

// All jobs share one context. Returns {done:[{job, record, label}], failed:[{job, error}]}; label is set when freshly fetched.
function runItemJobs_(jobs, client, labelsById, nowMs) {
  const head = jobs[0];
  const enterContext = () => {
    client.start();
    client.selectUnit(head.unitOid);
    client.selectMenu(head.menuOid);
    if (head.courseOid) client.selectCourse(head.courseOid);
  };
  let entered = false, contextBroken = false;
  const done = [], failed = [];
  jobs.forEach(job => {
    const cached = labelsById[job.itemOid];
    if (cached && cached.labelJson && nowMs - Number(cached.fetchedAt) < CONFIG.labelCacheMs && cached.parserVersion === CONFIG.parserVersion) {
      done.push({ job, record: labelRecord_(job, JSON.parse(cached.labelJson), nowMs), label: null });
      return;
    }
    if (contextBroken) { failed.push({ job, error: new Error('NN:context unavailable') }); return; }
    try {
      if (!entered) { enterContext(); entered = true; }
      let html;
      try { html = client.label(job.itemOid); } catch (e) { enterContext(); html = client.label(job.itemOid); }
      const label = parseLabel(html);
      done.push({ job, record: labelRecord_(job, label, nowMs), label });
    } catch (e) {
      if (!entered || /NN:(start|unit|menu|course)/.test(String(e.message))) contextBroken = true;
      failed.push({ job, error: e });
    }
  });
  return { done, failed };
}

function finalizeScope_(st, scopeKey, nowMs) {
  const run = st.runs.find(r => r.scopeKey === scopeKey);
  if (!run || run.complete === true) return false;
  const expected = JSON.parse(run.expectedJson || '[]');
  const byKey = {};
  st.queue.forEach(j => { byKey[j.jobKey] = j; });
  const finished = expected.every(k => { const j = byKey['item|' + k]; return j && (j.state === 'done' || j.state === 'permanent_error'); });
  if (!finished) return false;
  markRemoved(st.menuData, scopeKey, new Set(expected));
  const rows = st.menuData.filter(r => r.scopeKey === scopeKey && r.status !== 'removed');
  const count = f => rows.filter(f).length;
  Object.assign(run, {
    complete: true, discovered: expected.length, nutritionOk: count(r => r.nutritionStatus === 'ok'),
    ingredientsOk: count(r => r.ingredientStatus === 'ok'), beef: count(r => r.beefStatus === 'beef'),
    clear: count(r => r.beefStatus === 'clear'), unknown: count(r => r.beefStatus === 'unknown'),
    errors: count(r => r.status === 'error'), updatedAt: nowMs,
  });
  return true;
}

function applyMenuJob_(st, job, result, nowMs) {
  // A future meal whose item list is unchanged keeps its data; only today's meals are always re-fetched.
  const keys = JSON.stringify(result.occurrences.map(o => o.recordKey));
  const prevRun = st.runs.find(r => r.scopeKey === job.scopeKey);
  if (st.today && job.menuDate > st.today && prevRun && prevRun.complete === true && prevRun.expectedJson === keys &&
    prevRun.traitsVersion === CONFIG.traitsVersion) {
    const qj = st.queue.find(j => j.jobKey === job.jobKey);
    if (qj) completeJob(qj, nowMs);
    return [];
  }
  const existing = {};
  st.menuData.forEach(r => { existing[r.recordKey] = r; });
  const occ = result.occurrences.map(o => {
    const prev = existing[o.recordKey];
    return Object.assign({}, o, { status: prev && prev.status !== 'removed' ? prev.status : 'pending' });
  });
  upsertRecords(st.menuData, occ, 'recordKey');
  mergeJobs(st.queue, result.itemJobs);
  upsertRecords(st.runs, [{
    scopeKey: job.scopeKey, menuDate: job.menuDate, unitOid: job.unitOid, hallName: job.hallName, mealName: job.mealName,
    expectedJson: JSON.stringify(result.occurrences.map(o => o.recordKey)), complete: false, discovered: result.occurrences.length, updatedAt: nowMs, traitsVersion: CONFIG.traitsVersion,
  }], 'scopeKey');
  const qj = st.queue.find(j => j.jobKey === job.jobKey);
  if (qj) completeJob(qj, nowMs);
  return finalizeScope_(st, job.scopeKey, nowMs) ? [job.scopeKey] : [];
}

function applyItemJobs_(st, outcome, nowMs) {
  const qByKey = {};
  st.queue.forEach(j => { qByKey[j.jobKey] = j; });
  const updates = [];
  outcome.done.forEach(d => {
    updates.push(Object.assign({ recordKey: d.job.recordKey }, d.record));
    if (d.label) {
      const row = { itemOid: d.job.itemOid, fetchedAt: nowMs, parserVersion: CONFIG.parserVersion, labelJson: JSON.stringify(d.label) };
      if (st.labelsById[d.job.itemOid]) Object.assign(st.labelsById[d.job.itemOid], row);
      else { st.labelsById[d.job.itemOid] = row; st.labels.push(row); }
    }
    if (qByKey[d.job.jobKey]) completeJob(qByKey[d.job.jobKey], nowMs);
  });
  outcome.failed.forEach(f => {
    const qj = qByKey[f.job.jobKey];
    if (!qj) return;
    failJob(qj, f.error, nowMs, 3);
    if (qj.state === 'permanent_error') updates.push({ recordKey: f.job.recordKey, status: 'error', lastError: qj.lastError, scrapedAt: nowMs });
  });
  upsertRecords(st.menuData, updates, 'recordKey');
  const completed = [];
  new Set(outcome.done.concat(outcome.failed).map(x => x.job.scopeKey)).forEach(s => { if (finalizeScope_(st, s, nowMs)) completed.push(s); });
  return completed;
}

function loadState_(store) {
  const st = { queue: store.load('ScrapeQueue'), menuData: store.load('MenuData'), runs: store.load('Runs'), labels: store.load('Labels'), labelsById: {} };
  st.labels.forEach(l => { st.labelsById[l.itemOid] = l; });
  return st;
}

function saveState_(store, st) {
  store.save('MenuData', st.menuData);
  store.save('Runs', st.runs);
  store.save('Labels', st.labels);
  store.save('ScrapeQueue', st.queue);
}

// Works the queue until empty, out of budget, or opts.maxIterations. opts.checkpointMs controls interim saves.
function workQueue_(store, client, clock, budgetMs, opts) {
  const o = opts || {};
  const maxIterations = o.maxIterations || Infinity;
  const checkpointMs = o.checkpointMs || 90000;
  const start = clock.now();
  if (!acquireLease_(store, start, budgetMs + 2 * 60 * 1000)) return { processed: 0, remaining: -1, mealsCompleted: [], skipped: true };
  const mealsCompleted = [];
  let processed = 0, iterations = 0, dirty = false, lastSave = start;
  let st;
  try {
    st = loadState_(store);
    st.today = o.today || null;
    while (iterations < maxIterations && (iterations === 0 || clock.now() - start < budgetMs)) {
      iterations++;
      const batch = claimBatch(st.queue, clock.now(), CONFIG.itemBatch, CONFIG.staleJobMs);
      if (!batch.length) break;
      dirty = true;
      if (batch[0].kind === 'menu') {
        try {
          const result = runMenuJob_(batch[0], client);
          applyMenuJob_(st, batch[0], result, clock.now()).forEach(s => mealsCompleted.push(s));
        } catch (e) {
          failJob(batch[0], e, clock.now(), 3);
        }
      } else {
        const outcome = runItemJobs_(batch, client, st.labelsById, clock.now());
        applyItemJobs_(st, outcome, clock.now()).forEach(s => mealsCompleted.push(s));
      }
      processed += batch.length;
      if (clock.now() - lastSave > checkpointMs) { saveState_(store, st); lastSave = clock.now(); dirty = false; }
    }
    if (dirty) saveState_(store, st);
  } finally {
    releaseLease_(store);
  }
  const remaining = st ? st.queue.filter(j => j.state !== 'done' && j.state !== 'permanent_error').length : -1;
  return { processed, remaining, mealsCompleted };
}

// Keeps menu dates cutoffISO through lastISO (no upper bound when lastISO is omitted): drops older menu data and
// finished jobs, everything dated after lastISO (pending jobs too), and labels older than labelCutoffMs.
function pruneStore_(store, cutoffISO, labelCutoffMs, lastISO) {
  const beyond = o => !!(lastISO && o.menuDate && String(o.menuDate) > lastISO);
  ['MenuData', 'Runs', 'ChefPicks'].forEach(t => store.save(t, pruneBefore(store.load(t), cutoffISO).filter(o => !beyond(o))));
  store.save('ScrapeQueue', store.load('ScrapeQueue').filter(j => !beyond(j) && !(j.menuDate < cutoffISO && (j.state === 'done' || j.state === 'permanent_error'))));
  store.save('Labels', store.load('Labels').filter(l => Number(l.fetchedAt) >= labelCutoffMs));
}

// UrlFetch calls per New York day, kept in Script Properties and added once per run.
function fetchesToday_(store, day) {
  return store.getProp('FETCH_DAY') === day ? Number(store.getProp('FETCH_COUNT') || 0) : 0;
}

function addFetches_(store, day, n) {
  return store.withLock(() => {
    const total = fetchesToday_(store, day) + n;
    store.setProp('FETCH_DAY', day);
    store.setProp('FETCH_COUNT', total);
    return total;
  });
}

function scrapeAllowed_(store, day) { return fetchesToday_(store, day) < CONFIG.scrapeFetchBudget; }
