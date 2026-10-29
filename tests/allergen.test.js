// Allergen classification: NetNutrition icon titles and ingredient keywords.
const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');

const g = loadGas(['Allergen.js']);
const plain = v => JSON.parse(JSON.stringify(v));

test('splitTraits separates allergens from diet traits and drops the suffix', () => {
  assert.deepStrictEqual(plain(g.splitTraits(['Soy Allergen', 'Gluten Free Friendly', 'Halal', 'Sesame', 'Coconut Allergen', 'Soy Allergen'])),
    { allergens: ['Soy', 'Sesame', 'Coconut'], diet: ['Gluten Free Friendly', 'Halal'] });
});

test('splitTraits keeps an unseen allergen title', () => {
  assert.deepStrictEqual(plain(g.splitTraits(['Mustard Allergen']).allergens), ['Mustard']);
});

test('switchesForNames maps Coconut to Tree Nuts and Coconut', () => {
  assert.deepStrictEqual(plain(g.switchesForNames(['Coconut'])), ['treenuts', 'coconut']);
  assert.deepStrictEqual(plain(g.switchesForNames(['Peanut'])), ['peanuts']);
});

test('switchesForNames maps Shellfish and ignores names with no switch', () => {
  assert.deepStrictEqual(plain(g.switchesForNames(['Shellfish'])), ['shellfish']);
  assert.deepStrictEqual(plain(g.switchesForNames(['Mustard'])), []);
});

test('inferredSwitches finds milk and wheat in ingredients', () => {
  const s = plain(g.inferredSwitches('Chicken, Butter (cream, salt), Enriched Wheat Flour'));
  assert.ok(s.includes('milk') && s.includes('wheat'), s.join());
  assert.ok(!s.includes('eggs'));
});

test('inferredSwitches does not read eggplant as eggs or buckwheat as wheat', () => {
  const s = plain(g.inferredSwitches('Eggplant, Buckwheat'));
  assert.ok(!s.includes('eggs') && !s.includes('wheat'), s.join());
});

test('inferredSwitches on empty text is empty', () => {
  assert.deepStrictEqual(plain(g.inferredSwitches('')), []);
  assert.deepStrictEqual(plain(g.inferredSwitches(null)), []);
});

test('switch list is the FDA nine plus coconut, then pork and beef, each with keywords', () => {
  assert.deepStrictEqual(plain(g.ALLERGEN_SWITCHES.map(s => s.id)),
    ['milk', 'eggs', 'fish', 'shellfish', 'treenuts', 'peanuts', 'wheat', 'soy', 'sesame', 'coconut', 'pork', 'beef']);
  g.ALLERGEN_SWITCHES.forEach(s => assert.ok(s.kw.length >= (['sesame', 'coconut', 'peanuts'].includes(s.id) ? 2 : 4), s.id));
  assert.strictEqual(g.ALLERGEN_SWITCHES.find(s => s.id === 'treenuts').note, 'Includes coconut');
});

// NetNutrition lists Pork and Crustaceans among its allergy filters.
test('Pork is an avoid switch, and Crustaceans maps to Shellfish', () => {
  assert.deepStrictEqual(plain(g.splitTraits(['Pork', 'Vegan']).allergens), ['Pork']);
  assert.deepStrictEqual(plain(g.switchesForNames(['Crustaceans'])), ['shellfish']);
  assert.ok(plain(g.inferredSwitches('Bacon bits, salt')).includes('pork'));
  assert.ok(!plain(g.inferredSwitches('Hamburger bun')).includes('pork'));
});

test('preferences match NetNutrition: Gluten Free Friendly, Halal, Heart Healthy, Vegan, Vegetarian', () => {
  assert.deepStrictEqual(plain(g.PREFERENCE_SWITCHES.map(p => [p.id, p.label])),
    [['gff', 'Gluten Free Friendly'], ['halal', 'Halal'], ['hearthealthy', 'Heart Healthy'], ['vegan', 'Vegan'], ['vegetarian', 'Vegetarian']]);
});

test('Beef is a hide switch matched by name and ingredients', () => {
  assert.deepStrictEqual(plain(g.switchesForNames(['Beef'])), ['beef']);
  assert.ok(plain(g.inferredSwitches('Ground beef, onion')).includes('beef'));
});
