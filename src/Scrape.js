// Scrape orchestration over a store ({load, save, withLock}) and an NnClient.
// Menu jobs discover course/item occurrences; item jobs fetch labels. Latest complete scrape wins.

function scopeKeyOf_(menuDate, unitOid, mealName) { return [menuDate, unitOid, mealName].join('|'); }

// Menu jobs for every listed menu dated fromISO or later.
function planSync(client, fromISO, units) {
  const jobs = [];
  client.start();
  (units || CONFIG.units).forEach(u => {
    const unit = client.selectUnit(u.unitOid);
    const hallName = unit.hallName || u.hallName;
    unit.menus.filter(m => m.menuDate >= fromISO).forEach(m => jobs.push({
      jobKey: 'menu|' + m.menuOid, kind: 'menu', contextKey: 'menu|' + m.menuOid, state: 'pending', attempts: 0,
      lastAttempt: 0, lastError: '', unitOid: u.unitOid, hallName, menuDate: m.menuDate, mealName: m.mealName,
      menuOid: m.menuOid, scopeKey: scopeKeyOf_(m.menuDate, u.unitOid, m.mealName),
    }));
  });
  return jobs;
}

function enqueueSync_(store, client, fromISO, nowMs, units) {
  const menuJobs = planSync(client, fromISO, units);
  store.withLock(() => {
    const queue = store.load('ScrapeQueue').filter(j => !(j.state === 'done' && j.menuDate < fromISO));
    store.save('ScrapeQueue', mergeJobs(queue, menuJobs));
  });
  return menuJobs.length;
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
  groups.forEach(gp => gp.items.forEach(it => {
    const recordKey = [job.menuDate, job.unitOid, job.menuOid, gp.courseOid, it.itemOid].join('|');
    occurrences.push({
      recordKey, scopeKey: job.scopeKey, menuDate: job.menuDate, hallName: job.hallName, unitOid: job.unitOid,
      mealName: job.mealName, menuOid: job.menuOid, courseOid: gp.courseOid, courseName: gp.courseName,
      categoryName: it.categoryName || gp.courseName, itemOid: it.itemOid, itemName: it.itemName, servingUnit: it.servingUnit,
    });
    itemJobs.push({
      jobKey: 'item|' + recordKey, kind: 'item', contextKey: [job.unitOid, job.menuOid, gp.courseOid].join('|'),
      state: 'pending', attempts: 0, lastAttempt: 0, lastError: '', unitOid: job.unitOid, menuOid: job.menuOid,
      courseOid: gp.courseOid, itemOid: it.itemOid, itemName: it.itemName, recordKey, scopeKey: job.scopeKey, menuDate: job.menuDate,
    });
  }));
  return { occurrences, itemJobs };
}

function labelRecord_(job, html, nowMs) {
  const l = parseLabel(html);
  const beef = classifyBeef({ itemName: job.itemName, ingredientsRaw: l.ingredientsRaw, ingredientStatus: l.ingredientStatus });
  const net = l.totalCarbsG === null || l.fiberG === null ? null : Math.max(0, l.totalCarbsG - l.fiberG);
  return {
    servingText: l.servingText, caloriesKcal: l.caloriesKcal, proteinG: l.proteinG, totalCarbsG: l.totalCarbsG,
    fiberG: l.fiberG, netCarbsG: net, fatG: l.fatG, sugarG: l.sugarG, sodiumMg: l.sodiumMg,
    ingredientsRaw: l.ingredientsRaw, beefStatus: beef.beefStatus, beefReason: beef.beefReason,
    nutritionStatus: l.nutritionStatus, ingredientStatus: l.ingredientStatus, notes: l.notes.join(','),
    status: 'ok', scrapedAt: nowMs, lastError: '', parserVersion: CONFIG.parserVersion + BEEF_RULES_VERSION,
  };
}

// All jobs share one context. Returns {done:[{job, record, html}], failed:[{job, error}]}.
function runItemJobs_(jobs, client, labelsById, nowMs) {
  const head = jobs[0];
  const enterContext = () => {
    client.start();
    client.selectUnit(head.unitOid);
    client.selectMenu(head.menuOid);
    if (head.courseOid) client.selectCourse(head.courseOid);
  };
  let entered = false;
  const done = [], failed = [];
  jobs.forEach(job => {
    const cached = labelsById[job.itemOid];
    if (cached && nowMs - Number(cached.fetchedAt) < CONFIG.labelCacheMs && cached.parserVersion === CONFIG.parserVersion) {
      done.push({ job, record: labelRecord_(job, cached.html, nowMs), html: null });
      return;
    }
    try {
      if (!entered) { enterContext(); entered = true; }
      let html;
      try { html = client.label(job.itemOid); } catch (e) { enterContext(); html = client.label(job.itemOid); }
      done.push({ job, record: labelRecord_(job, html, nowMs), html });
    } catch (e) {
      failed.push({ job, error: e });
    }
  });
  return { done, failed };
}

function finalizeScope_(scopeKey, queue, menuData, runs, nowMs) {
  const run = runs.find(r => r.scopeKey === scopeKey);
  if (!run || run.complete === true) return false;
  const expected = JSON.parse(run.expectedJson || '[]');
  const byKey = {};
  queue.forEach(j => { byKey[j.jobKey] = j; });
  const finished = expected.every(k => { const j = byKey['item|' + k]; return j && (j.state === 'done' || j.state === 'permanent_error'); });
  if (!finished) return false;
  markRemoved(menuData, scopeKey, new Set(expected));
  const rows = menuData.filter(r => r.scopeKey === scopeKey && r.status !== 'removed');
  const count = f => rows.filter(f).length;
  Object.assign(run, {
    complete: true, discovered: expected.length, nutritionOk: count(r => r.nutritionStatus === 'ok'),
    ingredientsOk: count(r => r.ingredientStatus === 'ok'), beef: count(r => r.beefStatus === 'beef'),
    clear: count(r => r.beefStatus === 'clear'), unknown: count(r => r.beefStatus === 'unknown'),
    errors: count(r => r.status === 'error'), updatedAt: nowMs, chefStale: true,
  });
  return true;
}

function commitMenuJob_(store, job, result, nowMs) {
  const queue = store.load('ScrapeQueue');
  const menuData = store.load('MenuData');
  const runs = store.load('Runs');
  const existing = {};
  menuData.forEach(r => { existing[r.recordKey] = r; });
  const occ = result.occurrences.map(o => {
    const prev = existing[o.recordKey];
    return Object.assign({}, o, { status: prev && prev.status !== 'removed' ? prev.status : 'pending' });
  });
  upsertRecords(menuData, occ, 'recordKey');
  mergeJobs(queue, result.itemJobs);
  const run = { scopeKey: job.scopeKey, menuDate: job.menuDate, unitOid: job.unitOid, hallName: job.hallName, mealName: job.mealName,
    expectedJson: JSON.stringify(result.occurrences.map(o => o.recordKey)), complete: false, discovered: result.occurrences.length, updatedAt: nowMs };
  upsertRecords(runs, [run], 'scopeKey');
  const qj = queue.find(j => j.jobKey === job.jobKey);
  if (qj) completeJob(qj, nowMs);
  store.save('ScrapeQueue', queue);
  store.save('MenuData', menuData);
  store.save('Runs', runs);
}

function commitItemJobs_(store, outcome, nowMs) {
  const queue = store.load('ScrapeQueue');
  const menuData = store.load('MenuData');
  const runs = store.load('Runs');
  const labels = store.load('Labels');
  const qByKey = {};
  queue.forEach(j => { qByKey[j.jobKey] = j; });
  const updates = [];
  outcome.done.forEach(d => {
    updates.push(Object.assign({ recordKey: d.job.recordKey }, d.record));
    if (d.html) upsertRecords(labels, [{ itemOid: d.job.itemOid, fetchedAt: nowMs, parserVersion: CONFIG.parserVersion, html: d.html }], 'itemOid');
    if (qByKey[d.job.jobKey]) completeJob(qByKey[d.job.jobKey], nowMs);
  });
  outcome.failed.forEach(f => {
    const qj = qByKey[f.job.jobKey];
    if (!qj) return;
    failJob(qj, f.error, nowMs, 3);
    if (qj.state === 'permanent_error') updates.push({ recordKey: f.job.recordKey, status: 'error', lastError: qj.lastError, scrapedAt: nowMs });
  });
  upsertRecords(menuData, updates, 'recordKey');
  const completed = [];
  const scopes = new Set(outcome.done.concat(outcome.failed).map(x => x.job.scopeKey));
  scopes.forEach(s => { if (finalizeScope_(s, queue, menuData, runs, nowMs)) completed.push(s); });
  store.save('ScrapeQueue', queue);
  store.save('MenuData', menuData);
  store.save('Runs', runs);
  store.save('Labels', labels);
  return completed;
}

// Works the queue until it is empty, the budget runs out, or opts.maxIterations is hit.
function workQueue_(store, client, clock, budgetMs, opts) {
  const maxIterations = (opts && opts.maxIterations) || Infinity;
  const start = clock.now();
  let processed = 0, iterations = 0;
  const mealsCompleted = [];
  while (iterations < maxIterations && (iterations === 0 || clock.now() - start < budgetMs)) {
    iterations++;
    const nowMs = clock.now();
    const batch = store.withLock(() => {
      const queue = store.load('ScrapeQueue');
      const b = claimBatch(queue, nowMs, CONFIG.itemBatch, CONFIG.staleJobMs);
      store.save('ScrapeQueue', queue);
      return b;
    });
    if (!batch.length) break;
    if (batch[0].kind === 'menu') {
      const job = batch[0];
      try {
        const result = runMenuJob_(job, client);
        store.withLock(() => commitMenuJob_(store, job, result, clock.now()));
      } catch (e) {
        store.withLock(() => {
          const queue = store.load('ScrapeQueue');
          const qj = queue.find(j => j.jobKey === job.jobKey);
          if (qj) failJob(qj, e, clock.now(), 3);
          store.save('ScrapeQueue', queue);
        });
      }
    } else {
      const labelsById = {};
      store.load('Labels').forEach(l => { labelsById[l.itemOid] = l; });
      const outcome = runItemJobs_(batch, client, labelsById, clock.now());
      store.withLock(() => commitItemJobs_(store, outcome, clock.now())).forEach(s => mealsCompleted.push(s));
    }
    processed += batch.length;
  }
  const remaining = store.load('ScrapeQueue').filter(j => j.state !== 'done' && j.state !== 'permanent_error').length;
  return { processed, remaining, mealsCompleted };
}

// Drops menu data dated before cutoffISO, finished jobs for old dates, and labels older than labelCutoffMs.
function pruneStore_(store, cutoffISO, labelCutoffMs) {
  store.withLock(() => {
    ['MenuData', 'Runs', 'ChefPicks'].forEach(t => store.save(t, pruneBefore(store.load(t), cutoffISO)));
    store.save('ScrapeQueue', store.load('ScrapeQueue').filter(j => !(j.menuDate < cutoffISO && (j.state === 'done' || j.state === 'permanent_error'))));
    store.save('Labels', store.load('Labels').filter(l => Number(l.fetchedAt) >= labelCutoffMs));
  });
}
