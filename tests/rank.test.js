const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');

const g = loadGas(['Config.js', 'Rank.js', 'ServiceDay.js']);
const item = (itemOid, caloriesKcal, proteinG, totalCarbsG, fiberG, fatG, beefStatus = 'clear') =>
  ({ itemOid, itemName: itemOid, caloriesKcal, proteinG, totalCarbsG, fiberG, fatG, beefStatus });

const adobo = item('adobo', 220, 24, 2, 0, 13);
const tomato = item('tomato', 420, 19, 34, 10, 28);
const pasta = item('pasta', 300, 5, 45, 0, 4);

test('config holds no personal goals', () => {
  assert.strictEqual(g.CONFIG.goals, undefined);
  assert.strictEqual(g.CONFIG.goalLimits, undefined);
  assert.strictEqual(g.CONFIG.rank.kcalCap, 670);
  assert.strictEqual(g.CONFIG.retentionDays, 3);
  assert.deepStrictEqual(Array.from(g.CONFIG.geminiModels), ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash']);
});

test('netCarbs needs both carbs and fiber', () => {
  assert.strictEqual(g.netCarbs({ totalCarbsG: 8, fiberG: null }), null);
  assert.strictEqual(g.netCarbs({ totalCarbsG: 8, fiberG: 1 }), 7);
  assert.strictEqual(g.netCarbs({ totalCarbsG: 1, fiberG: 3 }), 0);
});

test('high protein low carb ranks above high carb low protein', () => {
  const ranked = g.rankItems([pasta, tomato, adobo]).map(r => r.itemOid);
  assert.deepStrictEqual(ranked, ['adobo', 'tomato', 'pasta']);
});

test('lean protein outranks a larger fatty serving with more protein', () => {
  const lean = item('lean', 130, 25, 0, 0, 3);
  const fatty = item('fatty', 350, 35, 0, 0, 23);
  assert.deepStrictEqual(g.rankItems([fatty, lean]).map(r => r.itemOid), ['lean', 'fatty']);
});

test('a useful protein serving outranks tiny portions with excellent calorie efficiency', () => {
  const salmon = item('salmon', 180, 22, 9, 0, 6);
  const turkeySlice = item('turkey-slice', 30, 7, 0, 0, 0);
  const tiny = item('tiny', 8, 2, 0, 0, 0);
  assert.deepStrictEqual(g.rankItems([tiny, turkeySlice, salmon]).map(r => r.itemOid),
    ['salmon', 'turkey-slice', 'tiny']);
});

test('equal protein favors fewer calories, with net carbs breaking equal-efficiency ties', () => {
  const lean = item('lean', 150, 30, 0, 0, 3);
  const rich = item('rich', 240, 30, 0, 0, 13);
  const carbier = item('carbier', 240, 30, 10, 0, 9);
  assert.deepStrictEqual(g.rankItems([carbier, rich, lean]).map(r => r.itemOid), ['lean', 'rich', 'carbier']);
});

// Standard ranking (spec §6): protein per calorie first, lower net carbs rank higher, no daily targets.
test('same ratio, lower net carbs ranks higher', () => {
  const a = item('a', 300, 30, 5, 0, 10);
  const b = item('b', 300, 30, 40, 0, 10);
  assert.deepStrictEqual(g.rankItems([b, a]).map(r => r.itemOid), ['a', 'b']);
});

test('a tiny item does not win on ratio alone', () => {
  const a = item('a', 300, 30, 5, 0, 10);
  const c = item('c', 40, 6, 0, 0, 1);
  assert.deepStrictEqual(g.rankItems([c, a]).map(r => r.itemOid), ['a', 'c']);
});

test('a huge high-protein entree ranks below a lean one', () => {
  const a = item('a', 300, 30, 5, 0, 10);
  const d = item('d', 1200, 60, 30, 0, 50);
  assert.deepStrictEqual(g.rankItems([d, a]).map(r => r.itemOid), ['a', 'd']);
});

test('servings over 670 kcal take a penalty', () => {
  const over = g.scoreItem(item('e', 700, 25, 10, 0, 30)).score;
  const under = g.scoreItem(item('e', 650, 25, 10, 0, 30)).score;
  const ratioOnly = 25 / 700 / (25 / 650);
  assert.ok(over < under * ratioOnly, over + ' vs ' + under);
});

test('reasons are factual protein and carb statements', () => {
  const re = /^(\d+(\.\d+)?g protein|\d+\.\dg protein per 100 kcal|\d+(\.\d+)?g net carbs|\d+(\.\d+)?g protein, \d+(\.\d+)?g net carbs)$/;
  [item('a', 300, 30, 5, 0, 10), item('p', 300, 5, 45, 0, 4)].forEach(it => g.scoreItem(it).reasons.forEach(r => assert.ok(re.test(r), r)));
});

test('a larger lean serving still earns credit for additional protein', () => {
  const small = item('small', 130, 25, 0, 0, 3);
  const large = item('large', 260, 50, 0, 0, 6);
  assert.deepStrictEqual(g.rankItems([small, large]).map(r => r.itemOid), ['large', 'small']);
});

test('zero-calorie items produce finite scores without a protein-efficiency bonus', () => {
  const zero = item('zero', 0, 0, 0, 0, 0);
  assert.strictEqual(g.scoreItem(zero).score, 0);
});

test('rankItems excludes beef, unknown and missing macros', () => {
  const ranked = g.rankItems([adobo, item('b', 200, 30, 0, 0, 10, 'beef'), item('u', 200, 30, 0, 0, 10, 'unknown'), item('m', 200, null, 0, 0, 10)]);
  assert.deepStrictEqual(ranked.map(r => r.itemOid), ['adobo']);
  assert.strictEqual(ranked[0].rank, 1);
});

test('reasons explain the ranking', () => {
  const r = g.scoreItem(adobo);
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
