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

const B = g.chefBudget_(goals, cfg);
const tot = (p, c, k) => ({ proteinG: p, netCarbsG: c, caloriesKcal: k, fatG: 0 });
const item = (id, protein, kcal) => Object.assign(mk(id, protein), { itemOid: id, caloriesKcal: kcal === undefined ? 200 : kcal });

test('chefBudget_ is one third of goals, rounded', () => {
  assert.deepStrictEqual({ ...B }, { calories: 467, protein: 53, netCarbs: 17, fat: 21 });
});

test('plateMeetsGoal_ applies each goal rule', () => {
  assert.ok(g.plateMeetsGoal_('protein', tot(53, 40, 537), B, cfg));
  assert.ok(!g.plateMeetsGoal_('protein', tot(52, 0, 300), B, cfg));
  assert.ok(!g.plateMeetsGoal_('protein', tot(80, 0, 538), B, cfg));
  assert.ok(g.plateMeetsGoal_('lowcarb', tot(43, 17, 900), B, cfg));
  assert.ok(!g.plateMeetsGoal_('lowcarb', tot(60, 18, 400), B, cfg));
  assert.ok(!g.plateMeetsGoal_('lowcarb', tot(41, 5, 400), B, cfg));
  assert.ok(g.plateMeetsGoal_('lighter', tot(32, 30, 373), B, cfg));
  assert.ok(!g.plateMeetsGoal_('lighter', tot(4, 10, 150), B, cfg));
  assert.ok(!g.plateMeetsGoal_('lighter', tot(40, 10, 375), B, cfg));
  assert.ok(g.plateMeetsGoal_('tasty', tot(53, 34, 700), B, cfg));
  assert.ok(!g.plateMeetsGoal_('tasty', tot(53, 35, 600), B, cfg));
  assert.ok(!g.plateMeetsGoal_('tasty', tot(53, 10, 702), B, cfg));
  assert.ok(!g.plateMeetsGoal_('bogus', tot(99, 0, 100), B, cfg));
});

test('request lists up to listMax ranked items with stations and names all four goals', () => {
  const ranked = g.rankItems(Array.from({ length: 50 }, (_, i) => mk(i, 10 + i)), goals);
  const req = g.buildChefRequest({ mode: 'normal', hallName: 'Lakeside', mealName: 'Dinner', menuDate: '2026-10-22', ranked, eligible: ranked, goals, cfg });
  assert.strictEqual(new Set(req.prompt.match(/\bI\d+\b/g)).size, 40);
  assert.ok(req.prompt.includes('I49') && !/\bI0\b/.test(req.prompt));
  assert.ok(req.prompt.includes('Entree'));
  for (const s of ['protein', 'lowcarb', 'lighter', 'tasty', '467', '53', '17', '701', '34', '32']) assert.ok(req.prompt.includes(s), s);
  assert.deepStrictEqual([...req.schema.properties.plates.items.properties.goal.enum], ['protein', 'lowcarb', 'lighter', 'tasty']);
});

test('validateChefOutput keeps plates that meet their goal, in goal order', () => {
  const byId = { P: item('P', 30), V: item('V', 2, 60) };
  const raw = '```json\n' + JSON.stringify({ plates: [
    { goal: 'tasty', title: 'T', items: [{ itemOid: 'P', servings: 2 }, { itemOid: 'V', servings: 1 }] },
    { goal: 'protein', title: 'Pr', items: [{ itemOid: 'P', servings: 2 }, { itemOid: 'ZZ', servings: 1 }] },
    { goal: 'protein', title: 'Dup goal', items: [{ itemOid: 'P', servings: 1 }] },
    { goal: 'lighter', title: 'L', items: [{ itemOid: 'V', servings: 1 }] },
    { goal: 'bogus', title: 'B', items: [{ itemOid: 'P', servings: 1 }] },
  ] }) + '\n```';
  const v = JSON.parse(JSON.stringify(g.validateChefOutput(raw, byId, cfg, goals)));
  assert.strictEqual(v.ok, true);
  assert.deepStrictEqual(v.plates.map(p => p.goal), ['protein', 'tasty']);
  assert.strictEqual(v.plates[0].totals.proteinG, 60);
  assert.deepStrictEqual(v.dropped, ['ZZ']);
  assert.strictEqual(v.title, 'Pr');
  assert.strictEqual(v.totals.proteinG, 60);
});

test('validateChefOutput drops a plate whose item set repeats an earlier plate', () => {
  const byId = { P: item('P', 30) };
  const same = [{ itemOid: 'P', servings: 2 }];
  const v = g.validateChefOutput({ plates: [{ goal: 'tasty', title: 'T', items: same }, { goal: 'protein', title: 'Pr', items: same }] }, byId, cfg, goals);
  assert.deepStrictEqual(Array.from(v.plates, p => p.goal), ['protein']);
});

test('validateChefOutput is structurally ok with zero goal-passing plates', () => {
  const byId = { V: item('V', 2) };
  const v = g.validateChefOutput({ plates: [{ goal: 'protein', title: 'x', items: [{ itemOid: 'V', servings: 1 }] }] }, byId, cfg, goals);
  assert.strictEqual(v.ok, true);
  assert.strictEqual(v.plates.length, 0);
  assert.strictEqual(v.totals, null);
});

test('validateChefOutput rejects garbage, unknown-only ids and the old single-plate shape', () => {
  const byId = { IA: mk('A', 20) };
  assert.strictEqual(g.validateChefOutput('not json', byId, cfg, goals).ok, false);
  assert.strictEqual(g.validateChefOutput({ plates: [{ goal: 'protein', items: [{ itemOid: 'X', servings: 1 }] }] }, byId, cfg, goals).ok, false);
  assert.strictEqual(g.validateChefOutput({ title: 't', items: [{ itemOid: 'IA', servings: 1 }] }, byId, cfg, goals).ok, false);
});

test('servings clamp to 1..servingsMax', () => {
  const byId = { P: item('P', 30), Q: item('Q', 10, 50) };
  const v = g.validateChefOutput({ plates: [{ goal: 'protein', title: 'p', items: [{ itemOid: 'P', servings: 0 }, { itemOid: 'Q', servings: 9 }] }] }, byId, cfg, goals);
  assert.deepStrictEqual(Array.from(v.plates[0].items, i => i.servings), [1, 3]);
});
