// Web app entry and google.script.run endpoints. Public names are the only client-callable surface;
// everything else ends in "_". Responses carry menu data only — never properties or ids.

const ITEM_FIELDS_ = ['itemOid', 'itemName', 'courseName', 'categoryName', 'servingText', 'caloriesKcal', 'proteinG',
  'totalCarbsG', 'fiberG', 'netCarbsG', 'fatG', 'sugarG', 'sodiumMg', 'ingredientsRaw', 'beefStatus', 'beefReason',
  'nutritionStatus', 'ingredientStatus', 'status', 'courseIndex'];

// Station names in the dining hall's own order (scrape position), unpositioned by name, 'Other' last.
function stationsOf_(rows) {
  const first = {};
  rows.forEach(r => {
    const name = r.categoryName || r.courseName || 'Other';
    const i = typeof r.courseIndex === 'number' && isFinite(r.courseIndex) ? r.courseIndex : Infinity;
    if (!(name in first) || i < first[name]) first[name] = i;
  });
  return Object.keys(first).sort((a, b) => (a === 'Other') - (b === 'Other') || first[a] - first[b] || a.localeCompare(b));
}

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
    mealsByHall, mealsByDate, lastUnit: store.getProp('LAST_UNIT') || null, keys: typeof PAYLOAD_KEYS_ === 'undefined' ? {} : PAYLOAD_KEYS_, goals: goalsFrom_(store), defaults: CONFIG.goals, goalLimits: CONFIG.goalLimits, updatedAt: updated || null,
  };
}

function apiMealImpl_(store, menuDate, unitOid, mealName, preloadedRows) {
  const scopeKey = [menuDate, unitOid, mealName].join('|');
  const goals = goalsFrom_(store);
  const rows = preloadedRows || liveRows_(store, scopeKey);
  const run = store.load('Runs').find(r => r.scopeKey === scopeKey);
  const chefRow = store.load('ChefPicks').find(c => c.scopeKey === scopeKey);
  const picks = rankItems(rows.filter(r => r.status === 'ok'), goals)
    .map(r => Object.assign(pick_(r, ITEM_FIELDS_), { score: r.score, reasons: r.reasons, rank: r.rank }));
  return {
    menuDate, unitOid, mealName,
    picks,
    stations: stationsOf_(rows),
    all: rows.map(r => {
      const item = pick_(r, ITEM_FIELDS_);
      if (hasScoreInputs(item)) item.nutritionScore = scoreItem(item, goals).score;
      return item;
    }).sort((a, b) => String(a.itemName).localeCompare(String(b.itemName))),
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

function apiSavePrioritiesImpl_(store, goals) {
  const out = {};
  Object.keys(CONFIG.goals).forEach(k => {
    const v = Number(goals && goals[k]);
    if (!isFinite(v) || v <= 0 || v > CONFIG.goalLimits[k]) throw new Error('Invalid ' + k);
    out[k] = Math.round(v);
  });
  // Still validated so old pages get the same errors, but goals are shared defaults now.
  return Object.assign({}, CONFIG.goals);
}

function apiSetHallImpl_(store, unitOid) {
  const u = String(unitOid);
  if (!CONFIG.units.some(x => x.unitOid === u)) throw new Error('Unknown hall');
  // The hall is remembered on each phone; the server keeps no per-user state.
  return u;
}

// The meal that is on now, or the next one; before the rollover the night is still yesterday's service day.
function pickMeal_(meals, minutes, mealEnds, rollover) {
  if (!meals || !meals.length) return null;
  const t = minutes < rollover ? minutes + 1440 : minutes;
  for (let i = 0; i < meals.length; i++) { const end = mealEnds[meals[i]]; if (end === undefined || t < end) return meals[i]; }
  return meals[meals.length - 1];
}

// First paint for the external page: boot plus the meal it will show first, in one round trip.
function apiStartImpl_(boot, mealFn) {
  const unitOid = boot.halls.some(h => h.unitOid === boot.lastUnit) ? boot.lastUnit : boot.halls[0].unitOid;
  const mealName = pickMeal_(boot.mealsByHall[unitOid] || [], boot.minutes, boot.mealEnds, boot.rollover);
  return { boot, unitOid, mealName, meal: mealName ? mealFn(boot.serviceDate, unitOid, mealName) : null };
}

// ---- JSON API for the Vercel-hosted page: GET ?action=&args=[...] for reads, POST {action,args} for writes ----

const API_READS_ = ['start', 'bootstrap', 'meal', 'ingredients', 'day'];

var API_ACTIONS_ = {
  start: () => apiStart(),
  bootstrap: () => apiBootstrap(),
  meal: (d, u, m) => apiMeal(d, u, m),
  ingredients: (d, u, m) => apiIngredients(d, u, m),
  day: d => apiDay(d),
  setHall: u => apiSetHall(u),
  savePriorities: goals => apiSavePriorities(goals),
  redoChef: (d, u, m) => apiRedoChef(d, u, m),
};

// Never throws: the page always gets {ok:true,data} or {ok:false,error}.
function routeApi_(action, args, impl) {
  if (!Object.prototype.hasOwnProperty.call(impl, action)) return { ok: false, error: 'Unknown action' };
  if (!Array.isArray(args)) return { ok: false, error: 'Bad args' };
  try { return { ok: true, data: impl[action].apply(null, args) }; } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
}

function handleGet_(params, impl) {
  impl = impl || API_ACTIONS_;
  if (API_READS_.indexOf(params.action) === -1 && Object.prototype.hasOwnProperty.call(impl, params.action)) return { ok: false, error: 'Use POST' };
  let args;
  try { args = params.args ? JSON.parse(params.args) : []; } catch (err) { return { ok: false, error: 'Bad request' }; }
  return routeApi_(params.action, args, impl);
}

function handlePost_(bodyText, impl) {
  let req;
  try { req = JSON.parse(bodyText); } catch (err) { return { ok: false, error: 'Bad request' }; }
  if (!req || typeof req !== 'object') return { ok: false, error: 'Bad request' };
  return routeApi_(req.action, req.args || [], impl || API_ACTIONS_);
}

function jsonOut_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

// ---- Client-callable surface (google.script.run) ----

function doPost(e) { return jsonOut_(handlePost_(e && e.postData ? e.postData.contents : '')); }

function doGet(e) {
  if (e && e.parameter && e.parameter.action) return jsonOut_(handleGet_(e.parameter));
  if (e && e.parameter && e.parameter.health === '1') {
    const runs = openStore_().load('Runs');
    const summary = runs.map(r => pick_(r, ['scopeKey', 'hallName', 'complete', 'discovered', 'nutritionOk', 'ingredientsOk', 'beef', 'clear', 'unknown', 'errors', 'updatedAt']));
    const chefs = openStore_().load('ChefPicks').map(c => pick_(c, ['scopeKey', 'mode', 'status', 'model', 'failCount', 'trail']));
    const queue = openStore_().load('ScrapeQueue');
    const states = {};
    queue.forEach(j => { states[j.state] = (states[j.state] || 0) + 1; });
    const day = nyNow_().iso;
    const fetches = { day, count: fetchesToday_(openStore_(), day), scrapeBudget: CONFIG.scrapeFetchBudget };
    return ContentService.createTextOutput(JSON.stringify({ queue: states, fetches, runs: summary, chef: chefs })).setMimeType(ContentService.MimeType.JSON);
  }
  if (e && e.parameter && e.parameter.meal) {
    const [d, u, m] = String(e.parameter.meal).split('|');
    return ContentService.createTextOutput(JSON.stringify(fastMeal_(d, u, m))).setMimeType(ContentService.MimeType.JSON);
  }
  // The page carries only the small boot payload; each meal loads from the warm cache afterwards.
  const tpl = HtmlService.createTemplateFromFile('Index');
  let boot = null;
  try { boot = cachedBoot_(); } catch (err) { console.log('boot read failed: ' + err.message); }
  tpl.bootJson = snapshotScriptJson_(boot);
  const out = tpl.evaluate()
    .setTitle('Oswego Dining')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
  const fav = props_().getProperty('FAVICON_URL');
  if (fav) { try { out.setFaviconUrl(fav); } catch (err) { console.log('favicon rejected: ' + err.message); } }
  return out;
}

function apiBootstrap() { return cachedBoot_(); }
function apiStart() { return apiStartImpl_(cachedBoot_(), fastMeal_); }
function apiMeal(menuDate, unitOid, mealName) { return fastMeal_(String(menuDate), String(unitOid), String(mealName)); }
function apiDay(menuDate) { return fastDay_(String(menuDate)); }
function apiIngredients(menuDate, unitOid, mealName) { return fastIngredients_(String(menuDate), String(unitOid), String(mealName)); }
function apiSetHall(unitOid) { return apiSetHallImpl_(openStore_(), unitOid); }
function apiSavePriorities(goals) { return { goals: apiSavePrioritiesImpl_(openStore_(), goals) }; }
// Redo no longer calls Gemini; Chef plans on the timer. Old pages get the current plate back.
function apiRedoChef(menuDate, unitOid, mealName) { return fastMeal_(String(menuDate), String(unitOid), String(mealName)); }
