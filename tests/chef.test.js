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

test('plateMeetsGoal_ applies the loosened dish limits', () => {
  assert.ok(g.plateMeetsGoal_('protein', tot(45, 40, 607), B, cfg));
  assert.ok(!g.plateMeetsGoal_('protein', tot(40, 0, 300), B, cfg));
  assert.ok(!g.plateMeetsGoal_('protein', tot(80, 0, 608), B, cfg));
  assert.ok(g.plateMeetsGoal_('lowcarb', tot(37, 17, 900), B, cfg));
  assert.ok(!g.plateMeetsGoal_('lowcarb', tot(60, 18, 400), B, cfg));
  assert.ok(!g.plateMeetsGoal_('lowcarb', tot(36, 5, 400), B, cfg));
  assert.ok(g.plateMeetsGoal_('lighter', tot(27, 30, 397), B, cfg));
  assert.ok(!g.plateMeetsGoal_('lighter', tot(26, 10, 300), B, cfg));
  assert.ok(!g.plateMeetsGoal_('lighter', tot(40, 10, 398), B, cfg));
  assert.ok(g.plateMeetsGoal_('tasty', tot(32, 43, 747), B, cfg));
  assert.ok(!g.plateMeetsGoal_('tasty', tot(32, 44, 600), B, cfg));
  assert.ok(!g.plateMeetsGoal_('tasty', tot(31, 10, 600), B, cfg));
  assert.ok(!g.plateMeetsGoal_('tasty', tot(53, 10, 748), B, cfg));
  assert.ok(!g.plateMeetsGoal_('bogus', tot(99, 0, 100), B, cfg));
});

test('request sends every eligible item grouped by station, Other last', () => {
  const ranked = g.rankItems(Array.from({ length: 120 }, (_, i) =>
    Object.assign(mk(i, 10 + (i % 30)), { categoryName: i % 3 === 0 ? 'Station - Deli' : i % 3 === 1 ? 'Cooper Rice Bar' : '' })), goals);
  const req = g.buildChefRequest({ mode: 'normal', hallName: 'Cooper', mealName: 'Dinner', menuDate: '2026-10-27', ranked, goals, cfg,
    stations: ['Cooper Rice Bar', 'Station - Deli'] });
  assert.strictEqual(new Set(req.prompt.match(/\bI\d+\b/g)).size, 120);
  assert.strictEqual(req.itemOids.length, 120);
  const rice = req.prompt.indexOf('## Cooper Rice Bar'), deli = req.prompt.indexOf('## Station - Deli'), other = req.prompt.indexOf('## Other');
  assert.ok(rice !== -1 && rice < deli && deli < other);
  for (const s of ['bowl', 'sandwich', 'wrap', 'role', 'steps', '42', '607', '37', '397', '27', '32', '747', '43']) assert.ok(req.prompt.includes(s), s);
  const p = req.schema.properties.plates.items.properties;
  assert.deepStrictEqual([...p.dish.enum], ['bowl', 'sandwich', 'wrap', 'salad', 'plate', 'breakfast']);
  assert.deepStrictEqual([...p.items.items.properties.role.enum], ['main', 'base', 'protein', 'topping', 'sauce', 'side']);
  assert.deepStrictEqual([...req.schema.properties.plates.items.properties.goal.enum], ['protein', 'lowcarb', 'lighter', 'tasty']);
});

test('request caps at listCap items', () => {
  const ranked = g.rankItems(Array.from({ length: 450 }, (_, i) => mk(i, 10)), goals);
  const req = g.buildChefRequest({ mode: 'normal', hallName: 'H', mealName: 'Dinner', menuDate: '2026-10-27', ranked, goals, cfg });
  assert.strictEqual(req.itemOids.length, 400);
});

test('validateChefOutput keeps plates that meet their goal, in goal order', () => {
  const byId = { P: item('P', 30), V: item('V', 2, 60) };
  const raw = '```json\n' + JSON.stringify({ plates: [
    { goal: 'tasty', title: 'T', items: [{ itemOid: 'P', servings: 2, role: 'main' }, { itemOid: 'V', servings: 1 }] },
    { goal: 'protein', title: 'Pr', items: [{ itemOid: 'P', servings: 2, role: 'main' }, { itemOid: 'ZZ', servings: 1 }] },
    { goal: 'protein', title: 'Dup goal', items: [{ itemOid: 'P', servings: 1, role: 'main' }] },
    { goal: 'lighter', title: 'L', items: [{ itemOid: 'V', servings: 1, role: 'main' }] },
    { goal: 'bogus', title: 'B', items: [{ itemOid: 'P', servings: 1, role: 'main' }] },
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
  const same = [{ itemOid: 'P', servings: 2, role: 'main' }];
  const v = g.validateChefOutput({ plates: [{ goal: 'tasty', title: 'T', items: same }, { goal: 'protein', title: 'Pr', items: same }] }, byId, cfg, goals);
  assert.deepStrictEqual(Array.from(v.plates, p => p.goal), ['protein']);
});

const dish = (goal, items, extra) => Object.assign({ goal, dish: 'bowl', title: goal, items }, extra);

test('validateChefOutput drops loose parts, keeps main-only and base+protein dishes', () => {
  const byId = { P: item('P', 30), R: item('R', 2, 150), S: item('S', 1, 40) };
  const v = g.validateChefOutput({ plates: [
    dish('protein', [{ itemOid: 'P', servings: 2, role: 'protein' }, { itemOid: 'S', servings: 1, role: 'sauce' }]),
    dish('lowcarb', [{ itemOid: 'P', servings: 2, role: 'main' }, { itemOid: 'S', servings: 1, role: 'topping' }]),
    dish('tasty', [{ itemOid: 'R', servings: 1, role: 'base' }, { itemOid: 'P', servings: 2, role: 'protein' }]),
  ] }, byId, cfg, goals);
  assert.deepStrictEqual(Array.from(v.plates, p => p.goal), ['lowcarb', 'tasty']);
});

test('unknown dish and role fall back to plate and topping', () => {
  const byId = { P: item('P', 30), S: item('S', 1, 40) };
  const v = g.validateChefOutput({ plates: [{ goal: 'lowcarb', dish: 'pizza', title: 'x',
    items: [{ itemOid: 'P', servings: 2, role: 'main' }, { itemOid: 'S', servings: 1, role: 'garnish' }] }] }, byId, cfg, goals);
  assert.strictEqual(v.plates[0].dish, 'plate');
  assert.deepStrictEqual(Array.from(v.plates[0].items, i => i.role), ['main', 'topping']);
});

test('steps are trimmed, capped, and unknown stations blanked', () => {
  const byId = { P: item('P', 30) };
  const steps = [{ station: 'Station - Deli', text: 'x'.repeat(100) }, { station: 'Moon Bar', text: 'Rice' }, { station: 'Station - Deli', text: '  ' },
    ...Array.from({ length: 6 }, (_, i) => ({ station: 'Station - Deli', text: 'S' + i }))];
  const v = g.validateChefOutput({ plates: [dish('lowcarb', [{ itemOid: 'P', servings: 2, role: 'main' }], { steps })] }, byId, cfg, goals, ['Station - Deli']);
  const s = v.plates[0].steps;
  assert.strictEqual(s.length, 6);
  assert.strictEqual(s[0].text.length, 80);
  assert.deepStrictEqual({ ...s[1] }, { station: '', text: 'Rice' });
});

test('more than itemsMax items are cut to itemsMax', () => {
  const byId = {}; for (let i = 0; i < 10; i++) byId['K' + i] = item('K' + i, 5, 30);
  const items = Object.keys(byId).map((id, i) => ({ itemOid: id, servings: 1, role: i ? 'topping' : 'main' }));
  const v = g.validateChefOutput({ plates: [dish('lowcarb', items)] }, byId, cfg, goals);
  assert.strictEqual(v.plates[0].items.length, 8);
});

test('validateChefOutput is not ok when no dish survives the gates', () => {
  const byId = { V: item('V', 2) };
  const v = g.validateChefOutput({ plates: [dish('protein', [{ itemOid: 'V', servings: 1, role: 'main' }])] }, byId, cfg, goals);
  assert.strictEqual(v.ok, false);
  assert.strictEqual(v.plates.length, 0);
});

test('validateChefOutput rejects garbage, unknown-only ids and the old single-plate shape', () => {
  const byId = { IA: mk('A', 20) };
  assert.strictEqual(g.validateChefOutput('not json', byId, cfg, goals).ok, false);
  assert.strictEqual(g.validateChefOutput({ plates: [{ goal: 'protein', items: [{ itemOid: 'X', servings: 1 }] }] }, byId, cfg, goals).ok, false);
  assert.strictEqual(g.validateChefOutput({ title: 't', items: [{ itemOid: 'IA', servings: 1 }] }, byId, cfg, goals).ok, false);
});

test('servings clamp to 1..servingsMax', () => {
  const byId = { P: item('P', 30), Q: item('Q', 10, 50) };
  const v = g.validateChefOutput({ plates: [{ goal: 'protein', title: 'p', items: [{ itemOid: 'P', servings: 0, role: 'main' }, { itemOid: 'Q', servings: 9 }] }] }, byId, cfg, goals);
  assert.deepStrictEqual(Array.from(v.plates[0].items, i => i.servings), [1, 3]);
});
