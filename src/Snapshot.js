// Fast reads for the phone: a tiny boot payload inlined in the page, and one cached payload per meal.
// The worker warms both after meals finish or Chef plates change; misses fall back to the sheets.

// Short wire names for meal items; the page expands them back with the same map.
var PAYLOAD_KEYS_ = {
  itemOid: 'o', itemName: 'n', categoryName: 'c', servingText: 's', caloriesKcal: 'k', proteinG: 'p', totalCarbsG: 't',
  fiberG: 'f', netCarbsG: 'nc', fatG: 'ft', beefStatus: 'b', beefReason: 'br', nutritionStatus: 'ns', status: 'st',
  rank: 'r', reasons: 'w', nutritionScore: 'sc', allergens: 'a', diet: 'd', inferred: 'ax', ingredientStatus: 'is',
};

// Values the page assumes when a field is absent.
const PAYLOAD_DEFAULTS_ = { status: 'ok', nutritionStatus: 'ok', beefStatus: 'clear', beefReason: 'no beef detected in ingredients', ingredientStatus: 'ok' };

// Allergen fields for the payload. allergens stays absent when icons were never captured, so the page can tell
// "none listed" from "not available". inferred: switch ids whose keywords appear in the ingredients.
function allergenFields_(it) {
  let t = null;
  try { t = it.traitsJson ? JSON.parse(it.traitsJson) : null; } catch (e) { t = null; }
  // Re-sort with today's switch list, so rows stored before Pork counted as an allergen still read right.
  if (t) t = splitTraits((t.allergens || []).concat(t.diet || []));
  const inferred = inferredSwitches(it.ingredientsRaw);
  // The beef check also reads names (burgers, steaks), so its verdict feeds the Beef switch.
  if (it.beefStatus === 'beef' && inferred.indexOf('beef') === -1) inferred.push('beef');
  // A row whose label never loaded (pending, errored) has no ingredient status; it must not default to 'ok' on the phone.
  return Object.assign({ ingredientStatus: it.ingredientStatus || 'missing' }, t ? { allergens: t.allergens || [], diet: (t.diet || []).length ? t.diet : null } : {},
    inferred.length ? { inferred } : {});
}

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
    const src = Object.assign({}, it, allergenFields_(it), ranks[it.itemOid] ? { rank: ranks[it.itemOid].rank, reasons: ranks[it.itemOid].reasons } : {});
    const o = {};
    Object.keys(PAYLOAD_KEYS_).forEach(f => {
      const v = src[f];
      if (v !== null && v !== undefined && v !== '' && PAYLOAD_DEFAULTS_[f] !== v) o[PAYLOAD_KEYS_[f]] = v;
    });
    return o;
  });
  return { menuDate: meal.menuDate, unitOid: meal.unitOid, mealName: meal.mealName, stations: meal.stations || [], all, chef: meal.chef, coverage: meal.coverage };
}

// Label values only the food sheet shows; they ride with the ingredients so the list stays small.
var LABEL_KEYS_ = { sugarG: 'sg', sodiumMg: 'so', notes: 'nt' };

// Per item id: i = ingredient text, l = extra label values. Fetched when a food sheet first opens.
function ingredientsPayload_(meal) {
  const i = {}, l = {};
  meal.all.forEach(it => {
    if (it.ingredientsRaw) i[it.itemOid] = it.ingredientsRaw;
    const o = {};
    Object.keys(LABEL_KEYS_).forEach(f => { if (it[f] !== null && it[f] !== undefined && it[f] !== '') o[LABEL_KEYS_[f]] = it[f]; });
    if (Object.keys(o).length) l[it.itemOid] = o;
  });
  return { i, l };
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
    // A failed plan retries in ~15 min, so an error plate must not let the phone trust the file for 4 h.
    return (!!p.chef && p.chef.status !== 'error') || ended;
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
    halls: boot.halls, mealEnds: boot.mealEnds, rollover: boot.rollover, keys: boot.keys, allergenSwitches: boot.allergenSwitches || [], preferenceSwitches: boot.preferenceSwitches || [],
    dates: boot.dates, mealsByDate: boot.mealsByDate, updatedAt: boot.updatedAt, hours: boot.hours || null, mealsByHall, meals,
  };
}

// Half-built days stay 5 min here; the worker re-warms the day file as soon as scraping or Chef finishes.
function putDay_(day) { putJsonCache_('day5|' + day.serviceDate, day, day.complete ? 6 * 3600 : 300); }

// Only today, tomorrow and dates the scrape knows get a day file; anything else answers empty without
// taking the lease or a cache slot, so junk dates can't block the real build.
function dayDateOk_(boot, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return false;
  return date === boot.serviceDate || date === addDaysISO(boot.serviceDate, 1) || Object.prototype.hasOwnProperty.call(boot.mealsByDate || {}, date);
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
    putJsonCache_('meal5|' + scope, mealPayload_(meal), 6 * 3600);
    putJsonCache_('ingr5|' + scope, ingredientsPayload_(meal), 6 * 3600);
  });
  const built = {};
  [boot.serviceDate, addDaysISO(boot.serviceDate, 1)].forEach(date => {
    putDay_(dayPayloadImpl_(boot, date, scope => built[scope] || getJsonCache_('meal5|' + scope), scope => {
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
  if (!boot || !boot.keys || !boot.preferenceSwitches || !boot.hours || boot.keys.nutritionScore !== PAYLOAD_KEYS_.nutritionScore || boot.serviceDate !== serviceDate(now.iso, now.minutes)) {
    boot = apiBootstrapImpl_(openStore_(), now);
    putJsonCache_('boot', boot, 6 * 3600);
  }
  boot.minutes = now.minutes;
  return boot;
}

function fastMeal_(menuDate, unitOid, mealName) {
  const key = 'meal5|' + [menuDate, unitOid, mealName].join('|');
  const hit = getJsonCache_(key);
  if (hit) return hit;
  const payload = mealPayload_(apiMealImpl_(openStore_(), menuDate, unitOid, mealName));
  if (payload.coverage.complete) putJsonCache_(key, payload, 6 * 3600);
  return payload;
}

function fastIngredients_(menuDate, unitOid, mealName) {
  const key = 'ingr5|' + [menuDate, unitOid, mealName].join('|');
  const hit = getJsonCache_(key);
  if (hit) return hit;
  const out = ingredientsPayload_(apiMealImpl_(openStore_(), menuDate, unitOid, mealName));
  putJsonCache_(key, out, 6 * 3600);
  return out;
}

// One day file from the warm cache. On misses only one caller builds (one shared MenuData read);
// the rest get what is warm, marked incomplete, so a cold cache at dinner rush never piles up.
function fastDay_(menuDate) {
  const hit = getJsonCache_('day5|' + menuDate);
  if (hit) return hit;
  const now = nyNow_();
  const boot = cachedBoot_();
  if (!dayDateOk_(boot, menuDate)) return dayPayloadImpl_(boot, menuDate, () => null, null, now.ms, now.minutes);
  const store = openStore_();
  const leaseKey = 'DAY_LEASE|' + menuDate;
  const lead = acquireLease_(store, now.ms, 60 * 1000, leaseKey);
  let memo = null;
  const build = scope => {
    memo = memo || memoStore_(store);
    const [d, u, m] = scope.split('|');
    const meal = apiMealImpl_(memo, d, u, m);
    const p = mealPayload_(meal);
    if (p.coverage.complete) {
      putJsonCache_('meal5|' + scope, p, 6 * 3600);
      putJsonCache_('ingr5|' + scope, ingredientsPayload_(meal), 6 * 3600);
    }
    return p;
  };
  try {
    const day = dayPayloadImpl_(boot, menuDate, scope => getJsonCache_('meal5|' + scope), lead ? build : null, now.ms, now.minutes);
    // A non-building caller's partial copy must not overwrite the builder's fuller one.
    if (lead || day.complete) putDay_(day);
    return day;
  } finally {
    if (lead) { try { releaseLease_(store, leaseKey); } catch (e) { console.log('day lease release skipped: ' + e.message); } }
  }
}
