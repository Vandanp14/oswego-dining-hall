const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');

const g = loadGas(['Beef.js']);
const cls = (itemName, ingredientsRaw, ingredientStatus) =>
  g.classifyBeef({ itemName, ingredientsRaw: ingredientsRaw || '', ingredientStatus: ingredientStatus || (ingredientsRaw ? 'ok' : 'missing') });
const status = (...a) => cls(...a).beefStatus;

test('explicit beef in ingredients is beef', () => {
  assert.strictEqual(status('Corned Beef', 'COC Beef Corned Round, Water'), 'beef');
  assert.strictEqual(status('Gummies', 'sugar, bovine gelatin'), 'beef');
  assert.strictEqual(status('Veal Parm'), 'beef');
});

test('burgers are beef by name unless another protein is named', () => {
  assert.strictEqual(status('Cheeseburger'), 'beef');
  assert.strictEqual(status('Turkey Burger', 'turkey, salt'), 'clear');
  assert.strictEqual(status('Black Bean Burger', 'black beans, oats'), 'clear');
  assert.strictEqual(status('Turkey Burger', 'turkey, beef fat'), 'beef');
});

test('pepperoni is fine unless ingredients name beef', () => {
  assert.strictEqual(status('Pepperoni Pizza', 'pork, spices'), 'clear');
  assert.strictEqual(status('Pepperoni Pizza', 'pork and beef, spices'), 'beef');
});

test('unnamed-animal meats are unknown unless ingredients name a non-beef animal', () => {
  assert.strictEqual(status('Italian Sausage', 'water, spices'), 'unknown');
  assert.strictEqual(status('Italian Sausage', 'pork, salt'), 'clear');
  assert.strictEqual(status('Meatballs', 'meat, breadcrumbs'), 'unknown');
});

test('unspecified broth, base, natural flavors do not block', () => {
  assert.strictEqual(status('Chicken Noodle Soup', 'chicken broth, natural flavors, noodles'), 'clear');
  assert.strictEqual(status('Vegetable Soup', 'water, base (salt, yeast)'), 'clear');
});

test('beefsteak tomato is not beef', () => {
  assert.strictEqual(status('Beefsteak Tomato Salad', 'beefsteak tomato, oil'), 'clear');
});

test('missing ingredients: allowlisted plain food is clear, otherwise unknown', () => {
  const c = cls('Baby Carrots');
  assert.strictEqual(c.beefStatus, 'clear');
  assert.strictEqual(c.beefReason, 'no ingredient list, name-based');
  assert.strictEqual(status('Hard Boiled Eggs'), 'clear');
  assert.strictEqual(status('Chef Special'), 'unknown');
});

test('every classification has a reason', () => {
  assert.ok(cls('Chef Special').beefReason.length > 0);
  assert.ok(cls('Corned Beef', 'beef').beefReason.includes('beef'));
});

test('non-beef steaks are not beef', () => {
  assert.strictEqual(status('BBQ Grilled Portobello Steak', 'portobello mushroom, bbq sauce'), 'clear');
  assert.strictEqual(status('Tuna Steak', 'tuna, oil'), 'clear');
  assert.strictEqual(status('Steak Fries', 'potatoes, oil'), 'clear');
  assert.strictEqual(status('Steak and Cheese Sub', 'bread, cheese'), 'beef');
});
