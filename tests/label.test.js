const test = require('node:test');
const assert = require('node:assert');
const { loadGas, fixture } = require('./load');

const g = loadGas(['Html.js', 'Label.js']);
const plain = v => JSON.parse(JSON.stringify(v));

test('parseLabel reads salad-bar item without ingredients', () => {
  const l = plain(g.parseLabel(fixture('label_baby_carrots_noingredients.html')));
  assert.strictEqual(l.itemName, 'Baby Carrots');
  assert.strictEqual(l.servingText, 'Ounce (28g)');
  assert.strictEqual(l.caloriesKcal, 10);
  assert.strictEqual(l.proteinG, 0);
  assert.strictEqual(l.totalCarbsG, 2);
  assert.strictEqual(l.fiberG, 0);
  assert.strictEqual(l.sodiumMg, 20);
  assert.strictEqual(l.ingredientStatus, 'missing');
  assert.strictEqual(l.ingredientsRaw, '');
  assert.strictEqual(l.nutritionStatus, 'ok');
  assert.ok(l.notes.includes('fiberG<1'));
});

test('parseLabel treats all-NA label as missing nutrition, not zero calories', () => {
  const l = plain(g.parseLabel(fixture('label_corned_beef_na.html')));
  assert.strictEqual(l.caloriesKcal, null);
  assert.strictEqual(l.proteinG, null);
  assert.strictEqual(l.nutritionStatus, 'missing');
  assert.strictEqual(l.ingredientStatus, 'ok');
  assert.ok(l.ingredientsRaw.startsWith('COC Beef Corned Round'));
});

test('parseLabel stops ingredients at end of text', () => {
  assert.strictEqual(g.parseLabel(fixture('label_corned_beef_hash.html')).ingredientsRaw, 'Corned Beef Hash');
});

test('parseLabel does not read Calories from Fat as calories', () => {
  const html = "<div id='nutritionLabel'><td class='cbo_nn_LabelHeader'>X</td> Serving Size: 1 ea Calories from Fat 90 Calories 220 Total Fat 13g Total Carbohydrate 2g Dietary Fiber 0g Protein 24g Ingredients: chicken</div>";
  const l = plain(g.parseLabel(html));
  assert.strictEqual(l.caloriesKcal, 220);
  assert.strictEqual(l.fatG, 13);
  assert.strictEqual(l.proteinG, 24);
  assert.strictEqual(l.nutritionStatus, 'ok');
});

test('parseLabel marks partial when some macros are NA', () => {
  const html = "<div id='nutritionLabel'><td class='cbo_nn_LabelHeader'>X</td> Calories 100 Total Fat 2g Total Carbohydrate 10g Dietary Fiber NA Protein 5g</div>";
  const l = plain(g.parseLabel(html));
  assert.strictEqual(l.fiberG, null);
  assert.strictEqual(l.nutritionStatus, 'partial');
});

test('parseLabel on empty body reports missing', () => {
  const l = plain(g.parseLabel(''));
  assert.strictEqual(l.nutritionStatus, 'missing');
  assert.strictEqual(l.ingredientStatus, 'missing');
});
