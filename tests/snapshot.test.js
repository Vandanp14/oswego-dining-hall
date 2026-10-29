const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');
const { memStore } = require('./memStore');

const g = loadGas(['Allergen.js', 'Config.js', 'Html.js', 'Hours.js', 'Table.js', 'Rank.js', 'ServiceDay.js', 'ChefLogic.js', 'Gemini.js', 'Chef.js', 'Api.js', 'Snapshot.js']);

const row = (date, meal, id, extra) => Object.assign({
  recordKey: [date, '1', meal, id].join('|'), scopeKey: [date, '1', meal].join('|'), menuDate: date, unitOid: '1', mealName: meal,
  itemOid: id, itemName: 'Item ' + id, servingText: '1 ea', caloriesKcal: 200, proteinG: 25, totalCarbsG: 3, fiberG: 1, netCarbsG: 2,
  fatG: 6, sugarG: 1, sodiumMg: 300, ingredientsRaw: 'chicken', beefStatus: 'clear', beefReason: 'ok', nutritionStatus: 'ok',
  ingredientStatus: 'ok', status: 'ok',
}, extra);

function store() {
  return memStore({
    MenuData: [row('2026-10-22', 'Dinner', 'A'), row('2026-10-22', 'Dinner', 'B', { proteinG: 40 }),
      row('2026-10-22', 'Dinner', 'BEEF', { beefStatus: 'beef' }), row('2026-10-23', 'Dinner', 'T'), row('2026-10-25', 'Dinner', 'Z')],
    Runs: ['2026-10-22', '2026-10-23', '2026-10-25'].map(d => ({ scopeKey: d + '|1|Dinner', menuDate: d, unitOid: '1', mealName: 'Dinner', complete: true, discovered: 1, updatedAt: 5 }))
      .concat([{ scopeKey: '2026-10-22|1|Lunch', menuDate: '2026-10-22', unitOid: '1', mealName: 'Lunch', complete: false }]),
  });
}

test('meal payload uses short keys, merges ranks, and leaves ingredients out', () => {
  const p = JSON.parse(JSON.stringify(g.mealPayload_(g.apiMealImpl_(store(), '2026-10-22', '1', 'Dinner'))));
  assert.strictEqual(p.picks, undefined);
  assert.strictEqual(p.all.length, 3);
  const b = p.all.find(i => i.o === 'B');
  assert.strictEqual(b.r, 1);
  assert.strictEqual(b.p, 40);
  assert.strictEqual(b.i, undefined);
  assert.strictEqual(b.ingredientsRaw, undefined);
  assert.strictEqual(b.b, undefined);
  assert.strictEqual(p.all.find(i => i.o === 'BEEF').b, 'beef');
  assert.strictEqual(p.all.find(i => i.o === 'BEEF').r, undefined);
  assert.strictEqual(p.coverage.complete, true);
});

test('ingredients payload maps item ids to text and the extra label values', () => {
  const m = JSON.parse(JSON.stringify(g.ingredientsPayload_(g.apiMealImpl_(store(), '2026-10-22', '1', 'Dinner'))));
  assert.strictEqual(m.i.A, 'chicken');
  assert.strictEqual(Object.keys(m.i).length, 3);
  assert.deepStrictEqual(m.l.A, { sg: 1, so: 300 });
});

test('short keys round-trip through the shared key map', () => {
  const keys = g.PAYLOAD_KEYS_;
  assert.strictEqual(keys.itemOid, 'o');
  assert.strictEqual(new Set(Object.values(keys)).size, Object.keys(keys).length);
});

test('warm scopes are complete meals for today and tomorrow only', () => {
  assert.deepStrictEqual(Array.from(g.warmScopes_(store(), '2026-10-22')).sort(), ['2026-10-22|1|Dinner', '2026-10-23|1|Dinner']);
});

test('a 250-item meal payload stays under a 50 KB phone budget', () => {
  const rows = Array.from({ length: 250 }, (_, i) => row('2026-10-22', 'Dinner', 'I' + i, { itemName: 'Grilled Lemon Herb Chicken Breast ' + i, ingredientsRaw: 'COC Chicken Breast 2624, Veg Garlic Chopped (garlic, water), Juice Lime Fresh, Bakery Oil Canola, Spices Cumin, Spices Paprika Smoked, Spices Salt Sea (salt)' }));
  const st = memStore({ MenuData: rows, Runs: [{ scopeKey: '2026-10-22|1|Dinner', menuDate: '2026-10-22', unitOid: '1', mealName: 'Dinner', complete: true }] });
  const size = JSON.stringify(g.mealPayload_(g.apiMealImpl_(st, '2026-10-22', '1', 'Dinner'))).length;
  assert.ok(size < 50000, 'payload ' + size);
});

test('inline json is safe inside a script tag', () => {
  const text = g.snapshotScriptJson_({ x: '</script><b>' });
  assert.ok(!text.includes('<'));
});

test('meal payload lists stations in NetNutrition order, unknowns last', () => {
  const s = memStore({
    MenuData: [row('2026-10-22', 'Dinner', 'A', { categoryName: 'Pizza', courseIndex: 2 }), row('2026-10-22', 'Dinner', 'B', { categoryName: 'Grill', courseIndex: 0 }),
      row('2026-10-22', 'Dinner', 'C', { categoryName: 'Grill', courseIndex: 0 }), row('2026-10-22', 'Dinner', 'D', { categoryName: '', courseName: '' })],
    Runs: [{ scopeKey: '2026-10-22|1|Dinner', menuDate: '2026-10-22', unitOid: '1', mealName: 'Dinner', complete: true, updatedAt: 1 }],
  });
  const p = g.mealPayload_(g.apiMealImpl_(s, '2026-10-22', '1', 'Dinner'));
  assert.deepStrictEqual(Array.from(p.stations), ['Grill', 'Pizza', 'Other']);
});

test('stations without a course position sort by name after numbered ones', () => {
  const s = memStore({
    MenuData: [row('2026-10-22', 'Dinner', 'A', { categoryName: 'Soup' }), row('2026-10-22', 'Dinner', 'B', { categoryName: 'Deli' }),
      row('2026-10-22', 'Dinner', 'C', { categoryName: 'Grill', courseIndex: 1 })],
    Runs: [{ scopeKey: '2026-10-22|1|Dinner', menuDate: '2026-10-22', unitOid: '1', mealName: 'Dinner', complete: true, updatedAt: 1 }],
  });
  assert.deepStrictEqual(Array.from(g.mealPayload_(g.apiMealImpl_(s, '2026-10-22', '1', 'Dinner')).stations), ['Grill', 'Deli', 'Soup']);
});

const ENDS = { Breakfast: 630, Lunch: 930, Dinner: 1200 };
const done = chef => ({ coverage: { complete: true }, chef });

test('dayComplete_ needs every meal complete with a Chef plate unless the meal has ended', () => {
  const byHall = { 1: ['Breakfast', 'Dinner'] };
  assert.strictEqual(g.dayComplete_({ '1|Breakfast': done(null), '1|Dinner': done({}) }, byHall, ENDS, 180, 700), true);
  assert.strictEqual(g.dayComplete_({ '1|Breakfast': done(null), '1|Dinner': done({}) }, byHall, ENDS, 180, 600), false);
  assert.strictEqual(g.dayComplete_({ '1|Dinner': done({}) }, byHall, ENDS, 180, 700), false);
  assert.strictEqual(g.dayComplete_({ '1|Breakfast': done({}), '1|Dinner': done(null) }, byHall, ENDS, 180, null), false);
  assert.strictEqual(g.dayComplete_({ '1|Breakfast': { coverage: { complete: false }, chef: {} }, '1|Dinner': done({}) }, byHall, ENDS, 180, 700), false);
  assert.strictEqual(g.dayComplete_({}, {}, ENDS, 180, 700), false);
});

test('dayComplete_ treats a nomatch Chef state as done', () => {
  assert.strictEqual(g.dayComplete_({ '1|Dinner': done({ status: 'nomatch' }) }, { 1: ['Dinner'] }, ENDS, 180, 700), true);
});

test('dayComplete_ counts the small hours as after every meal', () => {
  assert.strictEqual(g.dayComplete_({ '1|Dinner': done(null) }, { 1: ['Dinner'] }, ENDS, 180, 60), true);
});

test('dayPayloadImpl_ uses cached meals, builds misses only when allowed', () => {
  const boot = { serviceDate: '2026-10-22', halls: [{ unitOid: '1' }], mealEnds: ENDS, rollover: 180, keys: {}, allergenSwitches: [{ id: 'milk', label: 'Milk', nn: ['Milk'] }], dates: ['2026-10-22'],
    mealsByDate: { '2026-10-22': { 1: ['Lunch', 'Dinner'] } }, updatedAt: 5 };
  const cached = { '2026-10-22|1|Lunch': done({}) };
  const built = [];
  const a = g.dayPayloadImpl_(boot, '2026-10-22', k => cached[k] || null, k => { built.push(k); return done({}); }, 99, 600);
  assert.deepStrictEqual(built, ['2026-10-22|1|Dinner']);
  assert.strictEqual(a.complete, true);
  assert.deepStrictEqual(Object.keys(a.meals).sort(), ['1|Dinner', '1|Lunch']);
  assert.strictEqual(a.serviceDate, '2026-10-22'); assert.strictEqual(a.today, '2026-10-22'); assert.strictEqual(a.generatedAt, 99);
  assert.strictEqual(a.goals, undefined);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.allergenSwitches)), [{ id: 'milk', label: 'Milk', nn: ['Milk'] }]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.mealsByHall)), { 1: ['Lunch', 'Dinner'] });
  const b = g.dayPayloadImpl_(boot, '2026-10-22', k => cached[k] || null, null, 99, 600);
  assert.deepStrictEqual(Object.keys(b.meals), ['1|Lunch']);
  assert.strictEqual(b.complete, false);
});

test('dayPayloadImpl_ for a date with no meals is empty and incomplete', () => {
  const boot = { serviceDate: '2026-10-22', halls: [], mealEnds: ENDS, rollover: 180, mealsByDate: {} };
  const d = g.dayPayloadImpl_(boot, '2026-10-24', () => null, () => null, 1, null);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(d.meals)), {});
  assert.deepStrictEqual(JSON.parse(JSON.stringify(d.mealsByHall)), {});
  assert.strictEqual(d.complete, false);
});

test('a Chef error plate does not make the day complete', () => {
  const byHall = { 1: ['Dinner'] };
  assert.strictEqual(g.dayComplete_({ '1|Dinner': done({ status: 'error' }) }, byHall, ENDS, 180, 600), false);
  assert.strictEqual(g.dayComplete_({ '1|Dinner': done({ status: 'empty' }) }, byHall, ENDS, 180, 600), true);
});

test('dayDateOk_ accepts only today, tomorrow and listed dates', () => {
  const boot = { serviceDate: '2026-10-22', mealsByDate: { '2026-10-22': {}, '2026-10-23': {} } };
  assert.strictEqual(g.dayDateOk_(boot, '2026-10-22'), true);
  assert.strictEqual(g.dayDateOk_(boot, '2026-10-23'), true);
  for (const d of ['2026-10-21', '2026-10-25', '1999-01-01', 'junk', '2026-10-22x', 'x'.repeat(300)])
    assert.strictEqual(g.dayDateOk_(boot, d), false, d);
  assert.strictEqual(g.dayDateOk_({ serviceDate: '2026-10-22', mealsByDate: {} }, '2026-10-23'), true);
});

function fakeCache() {
  const m = {}, puts = [];
  return { m, puts, putAll: (map, ttl) => { puts.push({ keys: Object.keys(map).length, ttl }); Object.assign(m, map); }, put: (k, v) => { m[k] = v; },
    get: k => (k in m ? m[k] : null), getAll: keys => { const o = {}; keys.forEach(k => { if (k in m) o[k] = m[k]; }); return o; } };
}

test('a large day file (~1.5 MB) still fits the chunked cache', () => {
  const gc = loadGas(['Config.js', 'Gas.js']);
  const cache = fakeCache();
  gc.CacheService = { getScriptCache: () => cache };
  const big = { s: 'x'.repeat(1500000) };
  gc.putJsonCache_('day3|2026-10-22', big, 300);
  assert.strictEqual(gc.getJsonCache_('day3|2026-10-22').s.length, 1500000);
});

test('putDay_ keeps a half-built day 5 min on the server, a complete one 6 h', () => {
  const gc = loadGas(['Allergen.js', 'Config.js', 'Html.js', 'Hours.js', 'Table.js', 'Rank.js', 'ServiceDay.js', 'ChefLogic.js', 'Gemini.js', 'Chef.js', 'Api.js', 'Snapshot.js', 'Gas.js']);
  const cache = fakeCache();
  gc.CacheService = { getScriptCache: () => cache };
  gc.putDay_({ serviceDate: '2026-10-22', complete: false });
  gc.putDay_({ serviceDate: '2026-10-23', complete: true });
  assert.deepStrictEqual(cache.puts.map(p => p.ttl), [300, 6 * 3600]);
});

test('meal payload carries allergens, diet, inferred switches and full label values', () => {
  const s = store();
  s.save('MenuData', s.load('MenuData').map(r => r.itemOid === 'A' ? Object.assign({}, r, { traitsJson: JSON.stringify({ allergens: ['Soy'], diet: ['Vegan'] }), ingredientsRaw: 'tofu, cheese', notes: 'fatG<1' })
    : r.itemOid === 'B' ? Object.assign({}, r, { traitsJson: JSON.stringify({ allergens: [], diet: [] }), ingredientStatus: 'missing', ingredientsRaw: '' }) : r));
  const p = JSON.parse(JSON.stringify(g.mealPayload_(g.apiMealImpl_(s, '2026-10-22', '1', 'Dinner'))));
  const a = p.all.find(i => i.o === 'A'), b = p.all.find(i => i.o === 'B'), beef = p.all.find(i => i.o === 'BEEF');
  assert.deepStrictEqual(a.a, ['Soy']);
  assert.deepStrictEqual(a.d, ['Vegan']);
  assert.deepStrictEqual(a.ax, ['milk', 'soy']);
  assert.strictEqual(a.sg, undefined, 'sugar, sodium and notes ride in the ingredients payload');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.ingredientsPayload_(g.apiMealImpl_(s, '2026-10-22', '1', 'Dinner')))).l.A, { sg: 1, so: 300, nt: 'fatG<1' });
  assert.deepStrictEqual(b.a, []);
  assert.strictEqual(b.is, 'missing');
  assert.strictEqual(b.ax, undefined);
  assert.strictEqual(beef.a, undefined, 'not captured stays absent');
  assert.strictEqual(a.is, undefined, "ingredientStatus 'ok' is the default");
});

test('day, meal and ingredient caches use the v5 keys', () => {
  const gc = loadGas(['Allergen.js', 'Config.js', 'Html.js', 'Hours.js', 'Table.js', 'Rank.js', 'ServiceDay.js', 'ChefLogic.js', 'Gemini.js', 'Chef.js', 'Api.js', 'Snapshot.js', 'Gas.js']);
  const cache = fakeCache();
  gc.CacheService = { getScriptCache: () => cache };
  gc.putDay_({ serviceDate: '2026-10-22', complete: true });
  assert.ok(Object.keys(cache.m).some(k => k.startsWith('day5|')), Object.keys(cache.m).join());
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'Snapshot.js'), 'utf8');
  assert.ok(!/'(day|meal|ingr)3\|/.test(src));
  assert.ok(src.includes("'meal5|'") && src.includes("'ingr5|'"));
});

// Review #1: a row whose label never loaded (pending or errored) must not read as "ingredients ok" on the phone.
test('pending or errored rows are sent with ingredientStatus missing', () => {
  const s = store();
  s.save('MenuData', s.load('MenuData').map(r => r.itemOid === 'A' ? Object.assign({}, r, { ingredientStatus: '', ingredientsRaw: '', status: 'pending', traitsJson: JSON.stringify({ allergens: ['Soy'], diet: [] }) })
    : r.itemOid === 'B' ? Object.assign({}, r, { ingredientStatus: undefined, ingredientsRaw: '', status: 'error', traitsJson: JSON.stringify({ allergens: [], diet: [] }) }) : r));
  const p = JSON.parse(JSON.stringify(g.mealPayload_(g.apiMealImpl_(s, '2026-10-22', '1', 'Dinner'))));
  assert.strictEqual(p.all.find(i => i.o === 'A').is, 'missing');
  assert.strictEqual(p.all.find(i => i.o === 'B').is, 'missing');
});

test('traits stored before Pork was an allergen are re-sorted when served', () => {
  const s = store();
  s.save('MenuData', s.load('MenuData').map(r => r.itemOid === 'A' ? Object.assign({}, r, { traitsJson: JSON.stringify({ allergens: ['Soy'], diet: ['Pork', 'Halal'] }) }) : r));
  const a = JSON.parse(JSON.stringify(g.mealPayload_(g.apiMealImpl_(s, '2026-10-22', '1', 'Dinner')))).all.find(i => i.o === 'A');
  assert.deepStrictEqual(a.a, ['Soy', 'Pork']);
  assert.deepStrictEqual(a.d, ['Halal']);
});

test('items the beef check flags carry the beef switch even without the word beef', () => {
  const s = store();
  s.save('MenuData', s.load('MenuData').map(r => r.itemOid === 'BEEF' ? Object.assign({}, r, { itemName: 'Cheeseburger', ingredientsRaw: 'patty, bun', traitsJson: JSON.stringify({ allergens: [], diet: [] }) }) : r));
  const it = JSON.parse(JSON.stringify(g.mealPayload_(g.apiMealImpl_(s, '2026-10-22', '1', 'Dinner')))).all.find(i => i.o === 'BEEF');
  assert.ok(it.ax.includes('beef'), JSON.stringify(it));
});
