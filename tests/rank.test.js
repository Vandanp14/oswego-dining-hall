const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');

const g = loadGas(['Config.js', 'Rank.js', 'ServiceDay.js']);
const goals = { calories: 1400, protein: 160, netCarbs: 50, fat: 62 };
const item = (itemOid, caloriesKcal, proteinG, totalCarbsG, fiberG, fatG, beefStatus = 'clear') =>
  ({ itemOid, itemName: itemOid, caloriesKcal, proteinG, totalCarbsG, fiberG, fatG, beefStatus });

const adobo = item('adobo', 220, 24, 2, 0, 13);
const tomato = item('tomato', 420, 19, 34, 10, 28);
const pasta = item('pasta', 300, 5, 45, 0, 4);

test('config holds owner defaults', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.CONFIG.goals)), goals);
  assert.strictEqual(g.CONFIG.retentionDays, 3);
  assert.deepStrictEqual(Array.from(g.CONFIG.geminiModels), ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash']);
});

test('netCarbs needs both carbs and fiber', () => {
  assert.strictEqual(g.netCarbs({ totalCarbsG: 8, fiberG: null }), null);
  assert.strictEqual(g.netCarbs({ totalCarbsG: 8, fiberG: 1 }), 7);
  assert.strictEqual(g.netCarbs({ totalCarbsG: 1, fiberG: 3 }), 0);
});

test('high protein low carb ranks above high carb low protein', () => {
  const ranked = g.rankItems([pasta, tomato, adobo], goals).map(r => r.itemOid);
  assert.deepStrictEqual(ranked, ['adobo', 'tomato', 'pasta']);
});

test('rankItems excludes beef, unknown and missing macros', () => {
  const ranked = g.rankItems([adobo, item('b', 200, 30, 0, 0, 10, 'beef'), item('u', 200, 30, 0, 0, 10, 'unknown'), item('m', 200, null, 0, 0, 10)], goals);
  assert.deepStrictEqual(ranked.map(r => r.itemOid), ['adobo']);
  assert.strictEqual(ranked[0].rank, 1);
});

test('reasons explain the ranking', () => {
  const r = g.scoreItem(adobo, goals);
  assert.ok(r.reasons.includes('24g protein'));
  assert.ok(typeof r.score === 'number');
});

test('serviceDate rolls over at 03:00', () => {
  assert.strictEqual(g.serviceDate('2026-10-23', 60), '2026-10-22');
  assert.strictEqual(g.serviceDate('2026-10-23', 200), '2026-10-23');
  assert.strictEqual(g.serviceDate('2026-11-01', 0), '2026-10-31');
  assert.strictEqual(g.addDaysISO('2026-12-31', 1), '2027-01-01');
});

test('pickMeal follows the clock', () => {
  const bld = ['Breakfast', 'Lunch', 'Dinner'];
  assert.strictEqual(g.pickMeal(bld, 8 * 60), 'Breakfast');
  assert.strictEqual(g.pickMeal(bld, 10 * 60 + 45), 'Lunch');
  assert.strictEqual(g.pickMeal(bld, 23 * 60), 'Dinner');
  const cooper = ['Lunch', 'Dinner', 'Late Night'];
  assert.strictEqual(g.pickMeal(cooper, 22 * 60), 'Late Night');
  assert.strictEqual(g.pickMeal(cooper, 60), 'Late Night');
  assert.strictEqual(g.pickMeal(['Brunch', 'Dinner'], 9 * 60), 'Brunch');
  assert.strictEqual(g.pickMeal([], 600), null);
});
