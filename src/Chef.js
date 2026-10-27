// Chef generation: rank → choose mode → Gemini → validate → store in ChefPicks.
// A plate is current when it was made for the run's latest update and the current goals version.
// Failures keep the last good plate and back off: 15 min, doubling, capped at 6 h.
// Every model replying with well-formed dishes that all miss their goals is final (nomatch) until the menu changes;
// broken output is an error and backs off like an outage.

const CHEF_BACKOFF_MS_ = 15 * 60 * 1000;

// Everyone gets the owner's defaults; the old GOALS/GOALS_VERSION properties are ignored.
function goalsFrom_(store) { return Object.assign({}, CONFIG.goals); }

// Bumped when plate shape changes so every current meal is replanned once.
function goalsVersion_(store) { return 'defaults-dishes-1'; }

function liveRows_(store, scopeKey) {
  return store.load('MenuData').filter(r => r.scopeKey === scopeKey && r.status !== 'removed');
}

function chefDue_(store, nowMs) {
  const picks = {};
  store.load('ChefPicks').forEach(p => { picks[p.scopeKey] = p; });
  const gv = goalsVersion_(store);
  return store.load('Runs').filter(r => {
    if (r.complete !== true) return false;
    const p = picks[r.scopeKey];
    if (!p) return true;
    if (Number(p.nextTryAt || 0) > nowMs) return false;
    return String(p.forUpdatedAt) !== String(r.updatedAt) || String(p.goalsVersion) !== gv;
  });
}

function generateChef_(store, scopeKey, deps) {
  const cfg = CONFIG.chef;
  const goals = goalsFrom_(store);
  const rows = deps.rows || liveRows_(store, scopeKey);
  const stations = stationsOf_(rows);
  const ranked = rankItems(rows.filter(r => r.status === 'ok'), goals);
  const mode = chooseChefMode(ranked, cfg);
  const [menuDate, unitOid, mealName] = scopeKey.split('|');
  const run = store.load('Runs').find(r => r.scopeKey === scopeKey) || {};
  const rec = { scopeKey, menuDate, unitOid, mealName, mode, model: '', title: '', itemsJson: '[]', totalsJson: '{}', platesJson: '[]', status: 'ok', error: '', trail: '' };

  if (mode === 'none') {
    rec.status = 'empty';
  } else {
    try {
      const req = buildChefRequest({ mode, hallName: run.hallName || '', mealName, menuDate, ranked, goals, cfg, stations });
      const byId = {};
      ranked.filter(r => req.itemOids.indexOf(r.itemOid) !== -1).forEach(r => { byId[r.itemOid] = r; });
      const out = geminiGenerate_(req, deps.httpFn, deps.apiKey, CONFIG.geminiModels, t => {
        const v = validateChefOutput(t, byId, cfg, goals, stations);
        return v.ok || (v.parsed ? 'nofit' : 'unusable');
      });
      const v = validateChefOutput(out.text, byId, cfg, goals, stations);
      Object.assign(rec, { model: out.model, trail: trailText_(out.trail), status: 'ok', title: v.title,
        itemsJson: JSON.stringify(v.items), totalsJson: JSON.stringify(v.totals || {}), platesJson: JSON.stringify(v.plates) });
    } catch (e) {
      const nofit = !!(e.trail && e.trail.length) && e.trail.every(t => t.result === 'nofit');
      if (nofit) Object.assign(rec, { status: 'nomatch', title: 'No plate fit a goal today', trail: trailText_(e.trail) });
      else Object.assign(rec, { status: 'error', error: String(e.message || e).slice(0, 200), trail: trailText_(e.trail) });
    }
  }

  store.withLock(() => {
    const picks = store.load('ChefPicks');
    const prev = picks.find(p => p.scopeKey === scopeKey);
    let row;
    if (rec.status === 'error') {
      const fails = Number((prev && prev.failCount) || 0) + 1;
      const backoff = { failCount: fails, nextTryAt: deps.nowMs + Math.min(6 * 3600 * 1000, CHEF_BACKOFF_MS_ * Math.pow(2, fails - 1)), lastError: rec.error };
      row = prev && prev.status === 'ok' ? Object.assign({}, prev, backoff, { trail: rec.trail }) : Object.assign({}, rec, backoff, { generatedAt: deps.nowMs });
    } else {
      row = Object.assign({}, rec, { generatedAt: deps.nowMs, forUpdatedAt: run.updatedAt, goalsVersion: goalsVersion_(store), failCount: 0, nextTryAt: 0, lastError: '' });
    }
    if (deps.manual) row.manualAt = deps.nowMs;
    else if (prev && prev.manualAt) row.manualAt = prev.manualAt;
    upsertRecords(picks, [row], 'scopeKey');
    store.save('ChefPicks', picks);
  });
  return rec;
}

// "model:result 1234ms > …", so a slow or failing model shows up in ?health=1.
function trailText_(trail) {
  return (trail || []).map(t => t.model + ':' + t.result + ' ' + t.ms + 'ms').join(' > ');
}

// Automatic generation for due meals, spaced minGapMs apart, inside the time budget.
function chefTick_(store, deps, clock, budgetMs, sleepFn) {
  const start = clock.now();
  let n = 0;
  for (const run of chefDue_(store, start)) {
    if (clock.now() - start > budgetMs) break;
    if (n > 0 && sleepFn) sleepFn(CONFIG.chef.minGapMs);
    generateChef_(store, run.scopeKey, Object.assign({}, deps, { nowMs: clock.now() }));
    n++;
  }
  return n;
}
