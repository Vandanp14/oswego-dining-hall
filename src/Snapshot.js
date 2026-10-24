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

// A day file is complete when every listed meal finished scraping and has a Chef plate,
// except meals that already ended today. minutes is NY time for today, null for other dates.
function dayComplete_(meals, mealsByHall, mealEnds, rollover, minutes) {
  let any = false;
  const t = minutes === null ? null : (minutes < rollover ? minutes + 1440 : minutes);
  const ok = Object.keys(mealsByHall).every(unit => (mealsByHall[unit] || []).every(meal => {
    any = true;
    const p = meals[unit + '|' + meal];
    if (!p || !p.coverage || p.coverage.complete !== true) return false;
    const ended = t !== null && mealEnds[meal] !== undefined && t >= mealEnds[meal];
    return !!p.chef || ended;
  }));
  return any && ok;
}

// Every hall and meal for one service date in one payload. buildMeal is null when this caller may not build misses.
function dayPayloadImpl_(boot, date, cachedMeal, buildMeal, nowMs, minutes) {
  const mealsByHall = (boot.mealsByDate || {})[date] || {};
  const meals = {};
  Object.keys(mealsByHall).forEach(unit => (mealsByHall[unit] || []).forEach(meal => {
    const scope = [date, unit, meal].join('|');
    const p = cachedMeal(scope) || (buildMeal && buildMeal(scope));
    if (p) meals[unit + '|' + meal] = p;
  }));
  return {
    serviceDate: date, today: boot.serviceDate, generatedAt: nowMs,
    complete: dayComplete_(meals, mealsByHall, boot.mealEnds || {}, boot.rollover, date === boot.serviceDate ? minutes : null),
    halls: boot.halls, mealEnds: boot.mealEnds, rollover: boot.rollover, keys: boot.keys, goals: Object.assign({}, CONFIG.goals),
    dates: boot.dates, mealsByDate: boot.mealsByDate, updatedAt: boot.updatedAt, mealsByHall, meals,
  };
}

function putDay_(day) { putJsonCache_('day3|' + day.serviceDate, day, day.complete ? 6 * 3600 : 60); }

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
  const built = {};
  [boot.serviceDate, addDaysISO(boot.serviceDate, 1)].forEach(date => {
    putDay_(dayPayloadImpl_(boot, date, scope => built[scope] || getJsonCache_('meal3|' + scope), scope => {
      const [d, u, m] = scope.split('|');
      return (built[scope] = mealPayload_(apiMealImpl_(s, d, u, m)));
    }, now.ms, now.minutes));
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

// One day file from the warm cache. On misses only one caller builds (one shared MenuData read);
// the rest get what is warm, marked incomplete, so a cold cache at dinner rush never piles up.
function fastDay_(menuDate) {
  const hit = getJsonCache_('day3|' + menuDate);
  if (hit) return hit;
  const now = nyNow_();
  const boot = cachedBoot_();
  const store = openStore_();
  const lead = acquireLease_(store, now.ms, 60 * 1000, 'DAY_LEASE');
  let memo = null;
  const build = scope => {
    memo = memo || memoStore_(store);
    const [d, u, m] = scope.split('|');
    const meal = apiMealImpl_(memo, d, u, m);
    const p = mealPayload_(meal);
    if (p.coverage.complete) {
      putJsonCache_('meal3|' + scope, p, 6 * 3600);
      putJsonCache_('ingr3|' + scope, ingredientsPayload_(meal), 6 * 3600);
    }
    return p;
  };
  try {
    const day = dayPayloadImpl_(boot, menuDate, scope => getJsonCache_('meal3|' + scope), lead ? build : null, now.ms, now.minutes);
    // A non-building caller's partial copy must not overwrite the builder's fuller one.
    if (lead || day.complete) putDay_(day);
    return day;
  } finally {
    if (lead) releaseLease_(store, 'DAY_LEASE');
  }
}
