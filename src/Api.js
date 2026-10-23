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
  const dates = Array.from(new Set(store.load('Runs').map(r => r.menuDate))).filter(d => d >= today).sort();
  const updated = store.load('Runs').reduce((m, r) => Math.max(m, Number(r.updatedAt) || 0), 0);
  return {
    serviceDate: today, minutes: now.minutes, dates, mealEnds: CONFIG.mealEnds,
    halls: CONFIG.units.map(u => ({ unitOid: u.unitOid, hallName: u.hallName.replace(' Dining Hall', '') })),
    mealsByHall, goals: goalsFrom_(store), defaults: CONFIG.goals, updatedAt: updated || null,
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
      mode: chefRow.mode, title: chefRow.title, status: chefRow.status, error: chefRow.error, generatedAt: chefRow.generatedAt,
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
  const day = new Date(deps.nowMs).toISOString().slice(0, 10);
  const prev = store.load('ChefPicks').find(c => c.scopeKey === scopeKey);
  const wait = prev ? Number(prev.manualAt || 0) + cfg.redoCooldownMs - deps.nowMs : 0;
  if (wait > 0) return { error: 'Try again in ' + Math.ceil(wait / 1000) + 's' };
  const count = store.getProp('REDO_DAY') === day ? Number(store.getProp('REDO_COUNT') || 0) : 0;
  if (count >= cfg.redoDailyCap) return { error: 'Daily Chef limit reached. Try again tomorrow.' };
  store.setProp('REDO_DAY', day);
  store.setProp('REDO_COUNT', count + 1);
  const rec = generateChef_(store, scopeKey, deps);
  const picks = store.load('ChefPicks');
  const row = picks.find(c => c.scopeKey === scopeKey);
  row.manualAt = deps.nowMs;
  store.save('ChefPicks', picks);
  return rec.status === 'error' ? { error: 'Chef is busy right now. ' + rec.error } : apiMealImpl_(store, menuDate, unitOid, mealName);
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
  const changed = Object.keys(out).some(k => Number(before[k]) !== out[k]);
  if (changed) store.save('Runs', store.load('Runs').map(r => Object.assign(r, { chefStale: true })));
  return out;
}

// ---- Client-callable surface (google.script.run) ----

function doGet(e) {
  if (e && e.parameter && e.parameter.health === '1') {
    const runs = openStore_().load('Runs');
    const summary = runs.map(r => pick_(r, ['scopeKey', 'hallName', 'complete', 'discovered', 'nutritionOk', 'ingredientsOk', 'beef', 'clear', 'unknown', 'errors', 'updatedAt', 'chefStale']));
    const queue = openStore_().load('ScrapeQueue');
    const states = {};
    queue.forEach(j => { states[j.state] = (states[j.state] || 0) + 1; });
    return ContentService.createTextOutput(JSON.stringify({ queue: states, runs: summary })).setMimeType(ContentService.MimeType.JSON);
  }
  const out = HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Food Advisor')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
  const fav = props_().getProperty('FAVICON_URL');
  if (fav) { try { out.setFaviconUrl(fav); } catch (err) { console.log('favicon rejected: ' + err.message); } }
  return out;
}

function apiBootstrap() { return apiBootstrapImpl_(openStore_(), nyNow_()); }
function apiMeal(menuDate, unitOid, mealName) { return apiMealImpl_(openStore_(), String(menuDate), String(unitOid), String(mealName)); }
function apiSavePriorities(goals) { return apiSavePrioritiesImpl_(openStore_(), goals); }
function apiRedoChef(menuDate, unitOid, mealName) {
  const store = openStore_();
  return store.withLock(() => apiRedoChefImpl_(store, String(menuDate), String(unitOid), String(mealName),
    { httpFn: gasHttp_, apiKey: props_().getProperty('GEMINI_API_KEY'), nowMs: Date.now() }));
}
