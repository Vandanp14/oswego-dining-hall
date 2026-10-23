const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');

const g = loadGas(['Config.js', 'Rank.js', 'ChefLogic.js']);
const goals = { calories: 1400, protein: 160, netCarbs: 50, fat: 62 };
const cfg = g.CONFIG.chef;
const mk = (n, protein) => ({ itemOid: 'I' + n, itemName: 'Item ' + n, caloriesKcal: 200, proteinG: protein, totalCarbsG: 3, fiberG: 1, fatG: 5, beefStatus: 'clear', categoryName: 'Entree' });

test('chooseChefMode picks none, mix or normal', () => {
  assert.strictEqual(g.chooseChefMode([], cfg), 'none');
  assert.strictEqual(g.chooseChefMode(g.rankItems([mk(1, 30), mk(2, 30)], goals), cfg), 'mix');
  assert.strictEqual(g.chooseChefMode(g.rankItems([1, 2, 3, 4, 5].map(n => mk(n, 30)), goals), cfg), 'normal');
  assert.strictEqual(g.chooseChefMode(g.rankItems([1, 2, 3, 4, 5].map(n => mk(n, 1)), goals), cfg), 'mix');
});

test('normal mode sends only top N ranked items', () => {
  const ranked = g.rankItems(Array.from({ length: 15 }, (_, i) => mk(i, 10 + i)), goals);
  const req = g.buildChefRequest({ mode: 'normal', hallName: 'Lakeside Dining Hall', mealName: 'Dinner', menuDate: '2026-10-22', ranked, eligible: ranked, goals, cfg });
  const ids = req.prompt.match(/\bI\d+\b/g);
  assert.strictEqual(new Set(ids).size, 10);
  assert.ok(req.prompt.includes('I14'));
  assert.ok(!req.prompt.includes('I0 '));
  assert.strictEqual(req.schema.type, 'OBJECT');
});

test('mix mode sends all eligible items with categories', () => {
  const ranked = g.rankItems(Array.from({ length: 15 }, (_, i) => mk(i, 1)), goals);
  const req = g.buildChefRequest({ mode: 'mix', hallName: 'Cooper', mealName: 'Lunch', menuDate: '2026-10-22', ranked, eligible: ranked, goals, cfg });
  assert.strictEqual(new Set(req.prompt.match(/\bI\d+\b/g)).size, 15);
  assert.ok(req.prompt.includes('Entree'));
});

test('validateChefOutput strips fences, drops unknown ids, computes totals', () => {
  const a = mk('A', 20);
  const byId = { IA: a };
  const raw = '```json\n{"title":"Plate","items":[{"itemOid":"IA","servings":2},{"itemOid":"ZZZ","servings":1}]}\n```';
  const v = JSON.parse(JSON.stringify(g.validateChefOutput(raw, byId, cfg)));
  assert.strictEqual(v.ok, true);
  assert.strictEqual(v.items.length, 1);
  assert.deepStrictEqual(v.dropped, ['ZZZ']);
  assert.strictEqual(v.totals.proteinG, 40);
  assert.strictEqual(v.totals.netCarbsG, 4);
  assert.strictEqual(v.totals.caloriesKcal, 400);
});

test('validateChefOutput clamps servings and rejects garbage', () => {
  const byId = { IA: mk('A', 20), IB: mk('B', 10) };
  const v = g.validateChefOutput({ title: 't', items: [{ itemOid: 'IA', servings: 0 }, { itemOid: 'IB', servings: 9 }] }, byId, cfg);
  assert.deepStrictEqual(Array.from(v.items, i => i.servings), [1, 3]);
  assert.strictEqual(g.validateChefOutput('not json', byId, cfg).ok, false);
  assert.strictEqual(g.validateChefOutput('{"items":[{"itemOid":"X","servings":1}]}', byId, cfg).ok, false);
});
