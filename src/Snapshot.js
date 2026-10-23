// Fast reads for the phone: a tiny boot payload inlined in the page, and one cached payload per meal.
// The worker warms both after meals finish or Chef plates change; misses fall back to the sheets.

const MEAL_FIELDS_ = ['itemOid', 'itemName', 'categoryName', 'servingText', 'caloriesKcal', 'proteinG', 'totalCarbsG', 'fiberG',
  'netCarbsG', 'fatG', 'ingredientsRaw', 'beefStatus', 'beefReason', 'nutritionStatus', 'status'];

// Values the client assumes when a field is absent.
const PAYLOAD_DEFAULTS_ = { status: 'ok', nutritionStatus: 'ok', beefReason: 'no beef detected in ingredients' };

// Read-through wrapper so warming many meals loads each sheet once.
function memoStore_(store) {
  const memo = {};
  return Object.assign({}, store, { load(name) { if (!memo[name]) memo[name] = store.load(name); return JSON.parse(JSON.stringify(memo[name])); } });
}

// One item list with pick rank/reasons merged in; empty fields dropped.
function mealPayload_(meal) {
  const ranks = {};
  (meal.picks || []).forEach(p => { ranks[p.itemOid] = p; });
  const all = meal.all.map(it => {
    const o = {};
    MEAL_FIELDS_.forEach(f => { if (it[f] !== null && it[f] !== undefined && it[f] !== '' && PAYLOAD_DEFAULTS_[f] !== it[f]) o[f] = it[f]; });
    const p = ranks[it.itemOid];
    if (p) { o.rank = p.rank; o.reasons = p.reasons; }
    return o;
  });
  return { menuDate: meal.menuDate, unitOid: meal.unitOid, mealName: meal.mealName, all, chef: meal.chef, coverage: meal.coverage };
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
    putJsonCache_('meal|' + scope, mealPayload_(apiMealImpl_(s, d, u, m)), 6 * 3600);
  });
  // Expires a bit before the meal entries so the worker re-warms them before they lapse.
  CacheService.getScriptCache().put('warmed', '1', 5 * 3600);
  return boot;
}

function cachedBoot_() {
  const now = nyNow_();
  let boot = getJsonCache_('boot');
  if (!boot || boot.serviceDate !== serviceDate(now.iso, now.minutes)) {
    boot = apiBootstrapImpl_(openStore_(), now);
    putJsonCache_('boot', boot, 6 * 3600);
  }
  boot.minutes = now.minutes;
  return boot;
}

function fastMeal_(menuDate, unitOid, mealName) {
  const key = 'meal|' + [menuDate, unitOid, mealName].join('|');
  const hit = getJsonCache_(key);
  if (hit) return hit;
  const payload = mealPayload_(apiMealImpl_(openStore_(), menuDate, unitOid, mealName));
  if (payload.coverage.complete) putJsonCache_(key, payload, 6 * 3600);
  return payload;
}
