// Runs the page's <script id="my-plate"> block (pure plate model and calculations) in a vm.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const SRC = (PAGE.match(/<script id="my-plate">([\s\S]*?)<\/script>/) || [])[1];
const window = {};
if (SRC) vm.runInContext(SRC, vm.createContext({ window }));
const P = window.MyPlate;
const plain = v => JSON.parse(JSON.stringify(v));

const SCOPE = '2026-11-02|1|Lunch';
const OTHER = '2026-11-02|2|Dinner';
const CHICKEN = { itemOid: '101', itemName: 'Chicken', categoryName: 'Grill', servingText: '4 oz', caloriesKcal: 200, proteinG: 30, totalCarbsG: 4, fiberG: 1, fatG: 8,
  allergens: ['Soy'], diet: ['Halal'], inferred: [], ingredientStatus: 'ok', beefStatus: 'clear', nutritionStatus: 'ok', status: 'ok', ingredientsRaw: 'not stored' };
const RICE = { itemOid: '102', itemName: 'Rice', courseName: 'Sides', servingText: '1 cup', caloriesKcal: 100, proteinG: 2, totalCarbsG: 22, fiberG: 2, fatG: 0,
  allergens: [], ingredientStatus: 'ok', beefStatus: 'clear', nutritionStatus: 'ok', status: 'ok' };
const ctx = extra => Object.assign({ scope: SCOPE, hallName: 'Lakeside', createdServiceDate: '2026-11-02' }, extra);
const entry = (item, servings) => P.snapshot(item, servings === undefined ? 1 : servings, 5);
const build = (...entries) => entries.reduce((pl, e) => P.add(pl, e, ctx()).plate, null);
const item = (id, nutrition) => Object.assign({ itemOid: String(id), itemName: 'I' + id }, nutrition);

test('my-plate block exists', () => { assert.ok(SRC && P, 'web/index.html needs <script id="my-plate"> setting window.MyPlate'); });

test('two chicken servings plus half a rice serving add up', () => {
  const t = P.totals(build(entry(CHICKEN, 2), entry(RICE, 0.5)));
  assert.strictEqual(t.caloriesKcal.value, 450);
  assert.strictEqual(t.proteinG.value, 61);
  assert.strictEqual(t.totalCarbsG.value, 19);
  assert.strictEqual(t.fiberG.value, 3);
  assert.strictEqual(t.netCarbsG.value, 16);
  assert.strictEqual(t.fatG.value, 16);
  assert.deepStrictEqual(plain(t.fatG), { value: 16, missing: 0, count: 2 });
});

test('zero is known and missing is partial', () => {
  const one = P.totals(build(entry(item(1, { proteinG: 0 })), entry(item(2, {})))).proteinG;
  assert.deepStrictEqual(plain(one), { value: 0, missing: 1, count: 2 });
  assert.strictEqual(P.formatTotal(one, 'protein', 'g'), '0 g · Partial — 1 item missing protein');
  const both = P.totals(build(entry(item(1, {})), entry(item(2, {})))).proteinG;
  assert.strictEqual(both.value, null);
  assert.strictEqual(P.formatTotal(both, 'protein', 'g'), 'Not available');
  const two = P.totals(build(entry(item(1, { proteinG: 3 })), entry(item(2, {})), entry(item(3, {})))).proteinG;
  assert.strictEqual(P.formatTotal(two, 'protein', 'g'), '3 g · Partial — 2 items missing protein');
});

test('an empty or null plate has no known totals', () => {
  assert.deepStrictEqual(plain(P.totals(null).caloriesKcal), { value: null, missing: 0, count: 0 });
  assert.strictEqual(P.formatTotal(P.totals(null).caloriesKcal, 'calories', 'kcal'), 'Not available');
});

test('derive net carbs and round only at display', () => {
  assert.strictEqual(entry(item(1, { totalCarbsG: 3, fiberG: 5 })).nutrition.netCarbsG, 0);
  assert.strictEqual(entry(item(1, { totalCarbsG: 3 })).nutrition.netCarbsG, null);
  assert.strictEqual(entry(item(1, { totalCarbsG: 9, fiberG: 2, netCarbsG: 99 })).nutrition.netCarbsG, 7);
  const t = P.totals(build(entry(item(1, { proteinG: 0.14 })), entry(item(2, { proteinG: 0.14 })), entry(item(3, { proteinG: 0.14 })))).proteinG;
  assert.strictEqual(P.formatTotal(t, 'protein', 'g'), '0.4 g');
  assert.strictEqual(P.formatTotal({ value: 12.0, missing: 0, count: 1 }, 'protein', 'g'), '12 g');
});

test('duplicate ID keeps original nutrition across stations', () => {
  const first = entry(CHICKEN, 2);
  const changed = entry(Object.assign({}, CHICKEN, { categoryName: 'Deli', proteinG: 99 }), 1);
  const r = P.add(build(first), changed, ctx());
  assert.strictEqual(r.reason, 'added');
  assert.strictEqual(r.plate.items.length, 1);
  assert.strictEqual(r.plate.items[0].servings, 3);
  assert.strictEqual(r.plate.items[0].station, 'Grill');
  assert.strictEqual(r.plate.items[0].nutrition.proteinG, 30);
  const capped = P.add(r.plate, entry(CHICKEN, 4), ctx());
  assert.strictEqual(capped.reason, 'capped');
  assert.strictEqual(capped.changed, true);
  assert.strictEqual(capped.plate.items[0].servings, 5);
  const still = P.add(capped.plate, entry(CHICKEN, 1), ctx());
  assert.strictEqual(still.reason, 'capped');
  assert.strictEqual(still.changed, false);
});

test('failed confirmations never change old plate', () => {
  const old = build(entry(CHICKEN, 2));
  const before = plain(old);
  const inc = entry(RICE);
  const cross = { scope: OTHER, hallName: 'Cooper', createdServiceDate: '2026-11-02', hiddenReason: 'listed' };
  const a = P.add(old, inc, cross);
  assert.strictEqual(a.reason, 'filter-confirm');
  assert.strictEqual(a.changed, false);
  assert.deepStrictEqual(plain(a.plate), before);
  const b = P.add(old, inc, Object.assign({}, cross, { confirmedHidden: true }));
  assert.strictEqual(b.reason, 'scope-confirm');
  assert.strictEqual(b.changed, false);
  assert.deepStrictEqual(plain(b.plate), before);
  const scopeOnly = P.add(old, inc, Object.assign({}, cross, { confirmedReplace: true }));
  assert.strictEqual(scopeOnly.reason, 'filter-confirm');
  const c = P.add(old, inc, Object.assign({}, cross, { confirmedHidden: true, confirmedReplace: true }));
  assert.strictEqual(c.reason, 'added');
  assert.strictEqual(c.changed, true);
  assert.strictEqual(c.plate.scope, OTHER);
  assert.strictEqual(c.plate.hallName, 'Cooper');
  assert.deepStrictEqual(plain(c.plate.items.map(x => x.itemOid)), ['102']);
  assert.deepStrictEqual(plain(old), before);
});

test('a same-scope add keeps the plate creation day', () => {
  const r = P.add(build(entry(CHICKEN)), entry(RICE), ctx({ createdServiceDate: '2026-11-03' }));
  assert.strictEqual(r.plate.createdServiceDate, '2026-11-02');
  assert.strictEqual(r.plate.version, 1);
});

test('bounds and source integrity', () => {
  ['abc', '', '1.5', null, undefined, {}].forEach(id => assert.strictEqual(P.snapshot({ itemOid: id, itemName: 'X' }, 1, 0), null, String(id)));
  assert.strictEqual(entry({ itemOid: '-1200', itemName: 'Salad' }).itemOid, '-1200');
  assert.strictEqual(entry({ itemOid: 77, itemName: 'Numeric' }).itemOid, '77');
  [0, 0.25, 0.75, 5.5, -1, NaN, Infinity, '1'].forEach(s => assert.strictEqual(P.snapshot(CHICKEN, s, 0), null, String(s)));
  [0.5, 1.5, 5].forEach(s => assert.strictEqual(P.snapshot(CHICKEN, s, 0).servings, s));
  const bad = entry(item(1, { proteinG: NaN, fatG: -1, caloriesKcal: Infinity, totalCarbsG: '12', fiberG: 0 })).nutrition;
  assert.deepStrictEqual(plain(bad), { caloriesKcal: null, proteinG: null, totalCarbsG: null, fiberG: 0, netCarbsG: null, fatG: null });
  const longs = entry({ itemOid: '1', itemName: 'n'.repeat(400), categoryName: 's'.repeat(300), servingText: 'v'.repeat(300),
    allergens: Array.from({ length: 50 }, () => 'a'.repeat(150)), diet: ['x', 5, null], inferred: 'nope' });
  assert.strictEqual(longs.itemName.length, 300);
  assert.strictEqual(longs.station.length, 200);
  assert.strictEqual(longs.servingText.length, 200);
  assert.strictEqual(longs.allergens.length, 40);
  assert.strictEqual(longs.allergens[0].length, 100);
  assert.deepStrictEqual(plain(longs.diet), ['x']);
  assert.strictEqual(longs.inferred, null);
  const frozen = Object.freeze(Object.assign({}, CHICKEN, { allergens: Object.freeze(['Soy']) }));
  const snap = P.snapshot(frozen, 1, 0);
  snap.allergens.push('Other');
  assert.deepStrictEqual(plain(frozen.allergens), ['Soy']);
  assert.ok(!('ingredientsRaw' in snap), 'full ingredient text is not stored');
  assert.strictEqual(P.snapshot(CHICKEN, 1, NaN).sourceUpdatedAt, 0);
  // A hostile name must not reach an object prototype.
  assert.strictEqual(entry({ itemOid: '9', itemName: '__proto__' }).itemName, '__proto__');
  assert.strictEqual(entry({ itemOid: '9', itemName: 'X' }).allergens, null, 'absent allergens stay null');
});

test('thirty unique items fit, a thirty-first is refused, a duplicate still merges', () => {
  let pl = null;
  for (let i = 1; i <= 30; i++) pl = P.add(pl, entry(item(i, {})), ctx()).plate;
  assert.strictEqual(pl.items.length, 30);
  const over = P.add(pl, entry(item(31, {})), ctx());
  assert.strictEqual(over.reason, 'full');
  assert.strictEqual(over.changed, false);
  assert.strictEqual(over.plate.items.length, 30);
  const dup = P.add(pl, entry(item(30, {})), ctx());
  assert.strictEqual(dup.reason, 'added');
  assert.strictEqual(dup.plate.items[29].servings, 2);
});

test('invalid adds change nothing', () => {
  const old = build(entry(CHICKEN));
  assert.strictEqual(P.add(old, null, ctx()).reason, 'invalid');
  assert.strictEqual(P.add(old, null, ctx()).plate, old);
  ['2026-11-02|1', '2026-11-02|1|Lunch|x', '2026-02-30|1|Lunch', '2026-11-02|x|Lunch', '2026-11-02|1|', '|1|Lunch', 'n'.repeat(10), '2026-11-02|1|' + 'm'.repeat(201)]
    .forEach(scope => assert.strictEqual(P.add(old, entry(RICE), ctx({ scope })).reason, 'invalid', scope));
  assert.strictEqual(P.add(old, entry(RICE), ctx({ createdServiceDate: 'soon' })).reason, 'invalid');
});

test('setServings and remove are immutable and validated', () => {
  const old = build(entry(CHICKEN), entry(RICE));
  const before = plain(old);
  const next = P.setServings(old, '102', 2.5);
  assert.strictEqual(next.items[1].servings, 2.5);
  assert.deepStrictEqual(plain(old), before);
  assert.strictEqual(P.setServings(old, '102', 0.25), old);
  assert.strictEqual(P.setServings(old, 'nope', 1), old);
  const one = P.remove(old, '101');
  assert.deepStrictEqual(plain(one.items.map(x => x.itemOid)), ['102']);
  assert.deepStrictEqual(plain(old), before);
  assert.strictEqual(P.remove(one, '102'), null);
  assert.strictEqual(P.remove(old, 'nope'), old);
});

test('filter and removal warnings preserve entries', () => {
  const pl = build(entry(CHICKEN), entry(item(5, {})));
  const seen = [];
  const w = P.warnings(pl, { hideReason: e => { seen.push(e.allergens); return e.allergens === null ? 'incomplete' : null; } });
  assert.deepStrictEqual(plain(seen[1]), null);
  assert.deepStrictEqual(plain(w), { hiddenIds: ['5'], removedIds: [] });
  assert.strictEqual(pl.items.length, 2);
  const meal = (over, cov) => Object.assign({ menuDate: '2026-11-02', unitOid: '1', mealName: 'Lunch', all: [{ itemOid: '101' }], coverage: Object.assign({ complete: true, scraped: true, updatedAt: 10 }, cov) }, over);
  const none = () => null;
  assert.deepStrictEqual(plain(P.warnings(pl, { hideReason: none, meal: meal() }).removedIds), ['5']);
  [meal({}, { complete: false }), meal({}, { updatedAt: 5 }), meal({}, { updatedAt: 4 }), meal({}, { updatedAt: 'later' }), meal({}, { updatedAt: null }), meal({}, { scraped: false }),
    meal({ unitOid: '2' }), meal({ mealName: 'Dinner' }), meal({ all: null }), null, undefined]
    .forEach(m => assert.deepStrictEqual(plain(P.warnings(pl, { hideReason: none, meal: m }).removedIds), [], JSON.stringify(m)));
  const old = plain(pl); delete old.items[1].sourceUpdatedAt;
  assert.deepStrictEqual(plain(P.warnings(old, { hideReason: none, meal: meal() }).removedIds), ['5'], 'missing capture time counts as 0');
  assert.deepStrictEqual(plain(P.warnings(null, { hideReason: none })), { hiddenIds: [], removedIds: [] });
});

const exportPlate = () => build(entry(CHICKEN, 2), entry(item(5, { caloriesKcal: 10 }), 1.5));

test('export model keeps the plate scope and copies its rows', () => {
  const pl = exportPlate(), before = plain(pl);
  const m = P.exportModel(pl, { exportedAtText: 'Nov 2, 2026, 1:00 PM EST', warnings: { hiddenIds: [], removedIds: [] } });
  assert.strictEqual(m.title, 'My Plate');
  assert.strictEqual(m.hallName, 'Lakeside');
  assert.strictEqual(m.menuDate, '2026-11-02');
  assert.strictEqual(m.mealName, 'Lunch');
  assert.strictEqual(m.exportedAtText, 'Nov 2, 2026, 1:00 PM EST');
  assert.strictEqual(m.sourceName, 'SUNY Oswego Dining NetNutrition');
  assert.strictEqual(m.sourceUrl, 'https://netnutrition.cbord.com/nn-prod/oswego');
  assert.deepStrictEqual(plain(m.rows[0]), { itemName: 'Chicken', station: 'Grill', servingText: '4 oz', servings: 2, allergensText: 'Allergens listed: Soy', flags: [] });
  assert.strictEqual(m.rows[1].servings, 1.5);
  assert.strictEqual(m.rows[1].allergensText, 'Allergen info not available');
  assert.strictEqual(P.exportModel(build(entry(RICE)), {}).rows[0].allergensText, 'None listed by the dining hall');
  m.rows[0].flags.push('x');
  m.rows[0].itemName = 'changed';
  assert.deepStrictEqual(plain(pl), before);
  assert.strictEqual(P.exportModel(null, {}), null);
});

test('export model has all six totals with partial labels', () => {
  const m = P.exportModel(exportPlate(), {});
  assert.deepStrictEqual(plain(m.totals.map(t => t.label)), ['Calories', 'Protein', 'Total carbohydrate', 'Dietary fiber', 'Net carbs', 'Total fat']);
  assert.strictEqual(m.totals[0].text, '415 kcal');
  assert.strictEqual(m.totals[1].text, '60 g · Partial — 1 item missing protein');
});

test('export model carries every statement and warning', () => {
  const clean = P.exportModel(exportPlate(), {});
  ['Estimated from the dining hall’s listed servings. Actual portions and recipes may vary.', 'Net carbs = total carbohydrate − dietary fiber. Not an FDA label value.',
    '2,000 calories a day is used for general nutrition advice, but calorie needs vary.', 'Allergens as listed by the dining hall; cross-contact is possible. Talk to dining staff about food allergies.',
    'Temporary on this tab. Resets at the next 3 a.m. Eastern service-day change.'].forEach(s => assert.ok(clean.notices.includes(s), s));
  assert.ok(!clean.notices.includes('Some plate items are hidden by your current filters.'));
  const m = P.exportModel(exportPlate(), { warnings: { hiddenIds: ['5'], removedIds: ['101'] } });
  assert.ok(m.notices.includes('Some plate items are hidden by your current filters.'));
  assert.ok(m.notices.includes('Some plate items are no longer listed in the refreshed menu.'));
  assert.deepStrictEqual(plain(m.rows[1].flags), ['Hidden by your current filters']);
  assert.deepStrictEqual(plain(m.rows[0].flags), ['No longer listed in the refreshed menu']);
});

test('export model has no percent-of-goal or target language', () => {
  const m = JSON.stringify(P.exportModel(exportPlate(), {}));
  assert.ok(!/daily value|% ?dv|goal|target/i.test(m));
});

test('export rows carry the plate status labels', () => {
  const pl = build(entry({ itemOid: '1', itemName: 'Burger', beefStatus: 'beef', nutritionStatus: 'missing' }), entry({ itemOid: '2', itemName: 'Mystery', beefStatus: 'unknown', status: 'error' }));
  const m = P.exportModel(pl, {});
  assert.deepStrictEqual(plain(m.rows[0].flags), ['Beef', 'Nutrition missing']);
  assert.deepStrictEqual(plain(m.rows[1].flags), ['Unverified', 'Nutrition missing']);
});

test('addMany adds a whole dish at once, with its servings', () => {
  const r = P.addMany(null, [entry(CHICKEN, 2), entry(RICE, 0.5)], ctx());
  assert.strictEqual(r.reason, 'added');
  assert.strictEqual(r.added, 2);
  assert.deepStrictEqual(plain(r.plate.items.map(i => [i.itemOid, i.servings])), [['101', 2], ['102', 0.5]]);
  assert.strictEqual(P.totals(r.plate).caloriesKcal.value, 450);
});

test('addMany asks once for a different meal and changes nothing until answered', () => {
  const old = build(entry(RICE));
  const before = plain(old);
  const cross = { scope: OTHER, hallName: 'Cooper', createdServiceDate: '2026-11-02' };
  const asked = P.addMany(old, [entry(CHICKEN), entry(item(5, {}))], cross);
  assert.strictEqual(asked.reason, 'scope-confirm');
  assert.strictEqual(asked.changed, false);
  assert.deepStrictEqual(plain(asked.plate), before);
  const done = P.addMany(old, [entry(CHICKEN), entry(item(5, {}))], Object.assign({ confirmedReplace: true }, cross));
  assert.strictEqual(done.reason, 'added');
  assert.strictEqual(done.plate.scope, OTHER);
  assert.strictEqual(done.plate.items.length, 2);
  assert.deepStrictEqual(plain(old), before);
});

test('addMany is all or nothing when a hidden food, a full plate or a bad entry is involved', () => {
  const old = build(entry(RICE));
  const before = plain(old);
  const hidden = P.addMany(old, [entry(CHICKEN)], ctx({ hiddenReason: 'listed' }));
  assert.strictEqual(hidden.reason, 'filter-confirm');
  assert.deepStrictEqual(plain(hidden.plate), before);
  assert.strictEqual(P.addMany(old, [entry(CHICKEN)], ctx({ hiddenReason: 'listed', confirmedHidden: true })).reason, 'added');
  let full = null;
  for (let i = 1; i <= 29; i++) full = P.add(full, entry(item(i, {})), ctx()).plate;
  const over = P.addMany(full, [entry(item(40, {})), entry(item(41, {}))], ctx());
  assert.strictEqual(over.reason, 'full');
  assert.strictEqual(over.plate.items.length, 29);
  for (const bad of [[], [null], [entry(CHICKEN), null]]) assert.strictEqual(P.addMany(old, bad, ctx()).reason, 'invalid');
});

test('addMany reports foods that hit the serving limit', () => {
  const r = P.addMany(build(entry(CHICKEN, 4)), [entry(CHICKEN, 2), entry(RICE)], ctx());
  assert.strictEqual(r.reason, 'capped');
  assert.strictEqual(r.plate.items[0].servings, 5);
  assert.strictEqual(r.plate.items.length, 2);
});
