// Fast reads for the phone: a tiny boot payload inlined in the page, and one cached payload per meal.
// The worker warms both after meals finish or Chef plates change; misses fall back to the sheets.

// Short wire names for meal items; the page expands them back with the same map.
var PAYLOAD_KEYS_ = {
  itemOid: 'o', itemName: 'n', categoryName: 'c', servingText: 's', caloriesKcal: 'k', proteinG: 'p', totalCarbsG: 't',
  fiberG: 'f', netCarbsG: 'nc', fatG: 'ft', beefStatus: 'b', beefReason: 'br', nutritionStatus: 'ns', status: 'st',
  rank: 'r', reasons: 'w', nutritionScore: 'sc',
};

// Values the page assumes when a field is absent.
const PAYLOAD_DEFAULTS_ = { status: 'ok', nutritionStatus: 'ok', beefStatus: 'clear', beefReason: 'no beef detected in ingredients' };

// Read-through wrapper so warming many meals loads each sheet once.
function memoStore_(store) {
  const memo = {};
  return Object.assign({}, store, { load(name) { if (!memo[name]) memo[name] = store.load(name); return JSON.parse(JSON.stringify(memo[name])); } });
}

// One item list with pick rank/reasons merged in, short keys, defaults and ingredients left out.
function mealPayload_(meal) {
  const ranks = {};
  (meal.picks || []).forEach(p => { ranks[p.itemOid] = p; });
  const all = meal.all.map(it => {
    const src = Object.assign({}, it, ranks[it.itemOid] ? { rank: ranks[it.itemOid].rank, reasons: ranks[it.itemOid].reasons } : {});
    const o = {};
    Object.keys(PAYLOAD_KEYS_).forEach(f => {
      const v = src[f];
      if (v !== null && v !== undefined && v !== '' && PAYLOAD_DEFAULTS_[f] !== v) o[PAYLOAD_KEYS_[f]] = v;
    });
    return o;
  });
  return { menuDate: meal.menuDate, unitOid: meal.unitOid, mealName: meal.mealName, stations: meal.stations || [], all, chef: meal.chef, coverage: meal.coverage };
}

// Ingredient text per item id, fetched separately so the list itself stays small.
function ingredientsPayload_(meal) {
  const out = {};
  meal.all.forEach(it => { if (it.ingredientsRaw) out[it.itemOid] = it.ingredientsRaw; });
  return out;
}

function warmScopes_(store, today) {
  const tomorrow = addDaysISO(today, 1);
  return store.load('Runs').filter(r => r.complete === true && (r.menuDate === today || r.menuDate === tomorrow)).map(r => r.scopeKey);
}

// JSON that can sit inside <script> without closing it.
function snapshotScriptJson_(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// ---- Apps Script wiring ----

function warmCaches_(store) {
  const now = nyNow_();
  try { const old = spreadsheet_().getSheetByName('Snapshot'); if (old) spreadsheet_().deleteSheet(old); } catch (e) { /* obsolete sheet cleanup only */ }
  const s = memoStore_(store || openStore_());
  const boot = apiBootstrapImpl_(s, now);
  putJsonCache_('boot', boot, 6 * 3600);
  warmScopes_(s, boot.serviceDate).forEach(scope => {
    const [d, u, m] = scope.split('|');
    const meal = apiMealImpl_(s, d, u, m);
    putJsonCache_('meal3|' + scope, mealPayload_(meal), 6 * 3600);
    putJsonCache_('ingr3|' + scope, ingredientsPayload_(meal), 6 * 3600);
  });
  // Expires a bit before the meal entries so the worker re-warms them before they lapse.
  CacheService.getScriptCache().put('warmed', '1', 5 * 3600);
  return boot;
}

function cachedBoot_() {
  const now = nyNow_();
  let boot = getJsonCache_('boot');
  if (!boot || !boot.keys || !boot.goalLimits || boot.keys.nutritionScore !== PAYLOAD_KEYS_.nutritionScore || boot.serviceDate !== serviceDate(now.iso, now.minutes)) {
    boot = apiBootstrapImpl_(openStore_(), now);
    putJsonCache_('boot', boot, 6 * 3600);
  }
  boot.minutes = now.minutes;
  return boot;
}

function fastMeal_(menuDate, unitOid, mealName) {
  const key = 'meal3|' + [menuDate, unitOid, mealName].join('|');
  const hit = getJsonCache_(key);
  if (hit) return hit;
  const payload = mealPayload_(apiMealImpl_(openStore_(), menuDate, unitOid, mealName));
  if (payload.coverage.complete) putJsonCache_(key, payload, 6 * 3600);
  return payload;
}

function fastIngredients_(menuDate, unitOid, mealName) {
  const key = 'ingr3|' + [menuDate, unitOid, mealName].join('|');
  const hit = getJsonCache_(key);
  if (hit) return hit;
  const out = ingredientsPayload_(apiMealImpl_(openStore_(), menuDate, unitOid, mealName));
  putJsonCache_(key, out, 6 * 3600);
  return out;
}
