// Runs the page's <script id="allergens"> block (pure allergen filter helpers) in a vm.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const SRC = (PAGE.match(/<script id="allergens">([\s\S]*?)<\/script>/) || [])[1];
const window = {};
if (SRC) vm.runInContext(SRC, vm.createContext({ window }));
const A = window.Allergens;
const plain = v => JSON.parse(JSON.stringify(v));

// Same shape as boot.allergenSwitches (src/Allergen.js without keywords).
const S = [
  { id: 'milk', label: 'Milk', nn: ['Milk', 'Dairy'] }, { id: 'eggs', label: 'Eggs', nn: ['Eggs', 'Egg'] },
  { id: 'shellfish', label: 'Shellfish', nn: ['Shellfish', 'Crustacean Shellfish', 'Crustacean', 'Shrimp'] },
  { id: 'treenuts', label: 'Tree Nuts', note: 'Includes coconut', nn: ['Tree Nuts', 'Tree Nut', 'Coconut'] },
  { id: 'peanuts', label: 'Peanuts', nn: ['Peanut', 'Peanuts'] }, { id: 'coconut', label: 'Coconut', nn: ['Coconut'] },
];
const ok = extra => Object.assign({ allergens: [], inferred: undefined, ingredientStatus: 'ok' }, extra);

test('allergens block exists', () => { assert.ok(SRC && A, 'web/index.html needs <script id="allergens"> setting window.Allergens'); });

test('no selection hides nothing, even items without allergen info', () => {
  assert.strictEqual(A.hideReason({}, [], S), null);
});

test('an item that lists a selected allergen is hidden as listed', () => {
  assert.strictEqual(A.hideReason(ok({ allergens: ['Milk'] }), ['milk'], S), 'listed');
});

test('items scraped before allergens were captured hide as incomplete', () => {
  assert.strictEqual(A.hideReason({ ingredientStatus: 'ok' }, ['milk'], S), 'incomplete');
});

test('items with no ingredient list hide as incomplete', () => {
  assert.strictEqual(A.hideReason(ok({ ingredientStatus: 'missing' }), ['milk'], S), 'incomplete');
});

test('ingredients that mention a selected allergen hide the item', () => {
  assert.strictEqual(A.hideReason(ok({ inferred: ['milk'] }), ['milk'], S), 'ingredients');
});

test('an item with none listed, clean ingredients is shown', () => {
  assert.strictEqual(A.hideReason(ok({ inferred: ['eggs'] }), ['milk'], S), null);
});

test('Tree Nuts hides coconut items', () => {
  assert.strictEqual(A.hideReason(ok({ allergens: ['Coconut'] }), ['treenuts'], S), 'listed');
});

test('a shellfish icon title is matched by name', () => {
  assert.strictEqual(A.hideReason(ok({ allergens: ['Shellfish'] }), ['shellfish'], S), 'listed');
});

test('filterItems splits shown and hidden', () => {
  const r = A.filterItems([ok({ itemOid: 'a', allergens: ['Milk'] }), ok({ itemOid: 'b' })], ['milk'], S);
  assert.deepStrictEqual(plain(r.shown.map(i => i.itemOid)), ['b']);
  assert.deepStrictEqual(plain(r.hidden.map(i => i.itemOid)), ['a']);
});

test('a plate hides when any item would hide or is unknown', () => {
  const byId = { a: ok({ allergens: ['Peanut'] }), b: ok() };
  assert.strictEqual(A.plateHidden({ items: [{ itemOid: 'b' }] }, byId, ['peanuts'], S), false);
  assert.strictEqual(A.plateHidden({ items: [{ itemOid: 'b' }, { itemOid: 'a' }] }, byId, ['peanuts'], S), true);
  assert.strictEqual(A.plateHidden({ items: [{ itemOid: 'zz' }] }, byId, ['peanuts'], S), true);
  assert.strictEqual(A.plateHidden({ items: [{ itemOid: 'zz' }] }, byId, [], S), false);
});

test('saved selection survives bad JSON and unknown ids', () => {
  assert.deepStrictEqual(plain(A.parseSelection('{bad', S)), []);
  assert.deepStrictEqual(plain(A.parseSelection(null, S)), []);
  assert.deepStrictEqual(plain(A.parseSelection('["milk","nope"]', S)), ['milk']);
  assert.deepStrictEqual(plain(A.parseSelection('"milk"', S)), []);
});

// Banner: which filter is on, then hidden counts split by reason.
test('banner splits listed from incomplete and names the filter', () => {
  assert.strictEqual(A.bannerText({ listed: 210, incomplete: 125 }, ['milk', 'peanuts'], S),
    'Filter on: Milk, Peanuts. Hiding 210 that list or mention them · 125 with incomplete info. Cross-contact is still possible.');
  assert.strictEqual(A.bannerText({ listed: 1, incomplete: 0 }, ['milk'], S),
    'Filter on: Milk. Hiding 1 that lists or mentions it. Cross-contact is still possible.');
  assert.strictEqual(A.bannerText({ listed: 0, incomplete: 4 }, ['milk'], S),
    'Filter on: Milk. Hiding 4 with incomplete info. Cross-contact is still possible.');
  assert.strictEqual(A.bannerText({ listed: 0, incomplete: 0 }, ['milk'], S), 'Filter on: Milk. Nothing here is hidden. Cross-contact is still possible.');
});

test('banner explains a menu with no allergen info yet', () => {
  assert.strictEqual(A.bannerText({ listed: 0, incomplete: 9, noData: true }, ['milk'], S),
    'Filter on: Milk. Allergen info hasn’t loaded for this menu yet, so everything here is hidden. Check back later, or turn the filter off.');
});

test('filterItems counts listed (icon or ingredients) and incomplete separately', () => {
  const r = A.filterItems([ok({ allergens: ['Milk'] }), ok({ inferred: ['milk'] }), { ingredientStatus: 'ok' }, ok({ ingredientStatus: 'missing' }), ok()], ['milk'], S);
  assert.strictEqual(r.listed, 2);
  assert.strictEqual(r.incomplete, 2);
  assert.strictEqual(r.shown.length, 1);
});

test('noData is true only when no item carries allergen info', () => {
  assert.strictEqual(A.noData([{ ingredientStatus: 'ok' }, { ingredientStatus: 'ok' }]), true);
  assert.strictEqual(A.noData([{ ingredientStatus: 'ok' }, ok()]), false);
  assert.strictEqual(A.noData([]), false);
});

test('chips keep the dining hall names, up to three plus a count', () => {
  assert.deepStrictEqual(plain(A.chips(['Milk', 'Eggs', 'Wheat', 'Soy', 'Fish'])), { shown: ['Milk', 'Eggs', 'Wheat'], more: 2 });
  assert.deepStrictEqual(plain(A.chips(undefined)), { shown: [], more: 0 });
});

// Review #2: while hidden items are shown, the banner says so.
test('banner while showing hidden items says they are shown', () => {
  assert.strictEqual(A.bannerText({ listed: 3, incomplete: 2 }, ['milk'], S, true),
    'Filter on: Milk. Showing 5 hidden items, marked “Hidden by filter”. Cross-contact is still possible.');
});

// Preferences: show only items the dining hall marks with every selected preference.
const P = [{ id: 'vegan', label: 'Vegan', nn: ['Vegan'] }, { id: 'halal', label: 'Halal', nn: ['Halal'] }];

test('a preference hides items not marked with it', () => {
  assert.strictEqual(A.hideReason(ok({ diet: ['Vegan'] }), ['vegan'], S, P), null);
  assert.strictEqual(A.hideReason(ok({ diet: ['Vegetarian'] }), ['vegan'], S, P), 'pref');
  assert.strictEqual(A.hideReason(ok({}), ['vegan'], S, P), 'pref');
  assert.strictEqual(A.hideReason({ ingredientStatus: 'ok' }, ['vegan'], S, P), 'incomplete');
});

test('several preferences must all be marked; allergens still apply', () => {
  assert.strictEqual(A.hideReason(ok({ diet: ['Vegan', 'Halal'] }), ['vegan', 'halal'], S, P), null);
  assert.strictEqual(A.hideReason(ok({ diet: ['Vegan'] }), ['vegan', 'halal'], S, P), 'pref');
  assert.strictEqual(A.hideReason(ok({ diet: ['Vegan'], allergens: ['Milk'] }), ['vegan', 'milk'], S, P), 'listed');
});

test('a preference alone does not require an ingredient list', () => {
  assert.strictEqual(A.hideReason(ok({ diet: ['Vegan'], ingredientStatus: 'missing' }), ['vegan'], S, P), null);
});

test('filterItems counts preference misses; banner names them', () => {
  const r = A.filterItems([ok({ diet: ['Vegan'] }), ok({}), ok({ allergens: ['Milk'], diet: ['Vegan'] })], ['vegan', 'milk'], S, P);
  assert.strictEqual(r.pref, 1); assert.strictEqual(r.listed, 1); assert.strictEqual(r.shown.length, 1);
  assert.strictEqual(A.bannerText({ listed: 1, incomplete: 0, pref: 1 }, ['milk', 'vegan'], S, false, P),
    'Filter on: Milk, Vegan. Hiding 1 that lists or mentions Milk · 1 not marked Vegan. Cross-contact is still possible.');
});

test('saved selection keeps preference ids', () => {
  assert.deepStrictEqual(plain(A.parseSelection('["vegan","milk","nope"]', S, P)), ['vegan', 'milk']);
});
