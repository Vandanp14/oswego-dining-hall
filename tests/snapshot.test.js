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

test('meal payload merges ranks into one trimmed item list', () => {
  const p = JSON.parse(JSON.stringify(g.mealPayload_(g.apiMealImpl_(store(), '2026-10-22', '1', 'Dinner'))));
  assert.strictEqual(p.picks, undefined);
  assert.strictEqual(p.all.length, 3);
  const b = p.all.find(i => i.itemOid === 'B');
  assert.strictEqual(b.rank, 1);
  assert.strictEqual(b.ingredientsRaw, 'chicken');
  assert.strictEqual(b.sodiumMg, undefined);
  assert.strictEqual(b.score, undefined);
  assert.strictEqual(b.status, undefined);
  assert.strictEqual(b.nutritionStatus, undefined);
  assert.strictEqual(p.all.find(i => i.itemOid === 'BEEF').rank, undefined);
  assert.strictEqual(p.coverage.complete, true);
});

test('warm scopes are complete meals for today and tomorrow only', () => {
  assert.deepStrictEqual(Array.from(g.warmScopes_(store(), '2026-10-22')).sort(), ['2026-10-22|1|Dinner', '2026-10-23|1|Dinner']);
});

test('a 250-item meal payload stays under a 120 KB phone budget', () => {
  const rows = Array.from({ length: 250 }, (_, i) => row('2026-10-22', 'Dinner', 'I' + i, { itemName: 'Grilled Lemon Herb Chicken Breast ' + i, ingredientsRaw: 'COC Chicken Breast 2624, Veg Garlic Chopped (garlic, water), Juice Lime Fresh, Bakery Oil Canola, Spices Cumin, Spices Paprika Smoked, Spices Salt Sea (salt)' }));
  const st = memStore({ MenuData: rows, Runs: [{ scopeKey: '2026-10-22|1|Dinner', menuDate: '2026-10-22', unitOid: '1', mealName: 'Dinner', complete: true }] });
  const size = JSON.stringify(g.mealPayload_(g.apiMealImpl_(st, '2026-10-22', '1', 'Dinner'))).length;
  assert.ok(size < 120000, 'payload ' + size);
});

test('inline json is safe inside a script tag', () => {
  const text = g.snapshotScriptJson_({ x: '</script><b>' });
  assert.ok(!text.includes('<'));
});
