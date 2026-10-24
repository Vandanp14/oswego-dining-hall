const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');
const { memStore } = require('./memStore');

const g = loadGas(['Config.js', 'Table.js', 'Rank.js', 'ServiceDay.js', 'ChefLogic.js', 'Gemini.js', 'Chef.js', 'Api.js', 'Snapshot.js']);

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

test('ingredients payload maps item ids to text', () => {
  const m = JSON.parse(JSON.stringify(g.ingredientsPayload_(g.apiMealImpl_(store(), '2026-10-22', '1', 'Dinner'))));
  assert.strictEqual(m.A, 'chicken');
  assert.strictEqual(Object.keys(m).length, 3);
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
