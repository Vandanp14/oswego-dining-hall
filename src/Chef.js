// Chef generation: rank → choose mode → Gemini → validate → store in ChefPicks.

function goalsFrom_(store) {
  try { return Object.assign({}, CONFIG.goals, JSON.parse(store.getProp('GOALS') || '{}')); } catch (e) { return Object.assign({}, CONFIG.goals); }
}

function liveRows_(store, scopeKey) {
  return store.load('MenuData').filter(r => r.scopeKey === scopeKey && r.status !== 'removed');
}

function generateChef_(store, scopeKey, deps) {
  const cfg = CONFIG.chef;
  const rows = liveRows_(store, scopeKey).filter(r => r.status === 'ok');
  const goals = goalsFrom_(store);
  const ranked = rankItems(rows, goals);
  const mode = chooseChefMode(ranked, cfg);
  const [menuDate, unitOid, mealName] = scopeKey.split('|');
  const runs = store.load('Runs');
  const run = runs.find(r => r.scopeKey === scopeKey) || {};
  const rec = { scopeKey, menuDate, unitOid, mealName, mode, model: '', title: '', itemsJson: '[]', totalsJson: '{}', generatedAt: deps.nowMs, status: 'ok', error: '' };

  if (mode === 'none') {
    rec.status = 'empty';
  } else {
    try {
      const req = buildChefRequest({ mode, hallName: run.hallName || '', mealName, menuDate, ranked, eligible: ranked, goals, cfg });
      const byId = {};
      ranked.filter(r => req.itemOids.indexOf(r.itemOid) !== -1).forEach(r => { byId[r.itemOid] = r; });
      const out = geminiGenerate_(req, deps.httpFn, deps.apiKey, CONFIG.geminiModels);
      const v = validateChefOutput(out.text, byId, cfg);
      if (!v.ok) throw new Error('Chef output had no valid menu items');
      Object.assign(rec, { model: out.model, title: v.title, itemsJson: JSON.stringify(v.items), totalsJson: JSON.stringify(v.totals) });
    } catch (e) {
      Object.assign(rec, { status: 'error', error: String(e.message || e).slice(0, 200) });
    }
  }
  const picks = store.load('ChefPicks');
  const prev = picks.find(p => p.scopeKey === scopeKey) || {};
  upsertRecords(picks, [Object.assign({ manualAt: prev.manualAt || 0, manualCountDay: prev.manualCountDay || '', manualCount: prev.manualCount || 0 }, rec)], 'scopeKey');
  store.save('ChefPicks', picks);
  if (run.scopeKey && rec.status !== 'error') { run.chefStale = false; store.save('Runs', runs); }
  return rec;
}

// Automatic generation for complete meals whose chef pick is missing or stale, spaced minGapMs apart.
function chefTick_(store, deps, clock, budgetMs, sleepFn) {
  const start = clock.now();
  const due = store.load('Runs').filter(r => r.complete === true && r.chefStale !== false);
  let n = 0;
  for (const run of due) {
    if (clock.now() - start > budgetMs) break;
    if (n > 0 && sleepFn) sleepFn(CONFIG.chef.minGapMs);
    generateChef_(store, run.scopeKey, Object.assign({}, deps, { nowMs: clock.now() }));
    n++;
  }
  return n;
}
