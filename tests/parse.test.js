const test = require('node:test');
const assert = require('node:assert');
const { loadGas, fixture } = require('./load');

const g = loadGas(['Html.js', 'Parse.js']);
const plain = v => JSON.parse(JSON.stringify(v));

test('htmlToText decodes entities and collapses whitespace', () => {
  assert.strictEqual(g.htmlToText('<b>A&nbsp;&amp;</b>\n  B &#38; &#x26;'), 'A & B & &');
});

test('parseMenuList maps date headings to meal links for Cooper', () => {
  const menus = plain(g.parseMenuList(fixture('menuPanel_cooper.html')));
  assert.strictEqual(menus.length, 10);
  assert.deepStrictEqual(menus[0], { menuDate: '2026-10-22', mealName: 'Lunch', menuOid: '9527612' });
  assert.deepStrictEqual(menus[9], { menuDate: '2026-10-25', mealName: 'Late Night', menuOid: '9527621' });
});

test('parseMenuList reads Lakeside first menu', () => {
  assert.strictEqual(g.parseMenuList(fixture('menuPanel_lakeside.html'))[0].menuOid, '9527036');
});

test('parseHallName reads the hall from menu list header', () => {
  assert.strictEqual(g.parseHallName(fixture('menuPanel_cooper.html')), 'Cooper Dining Hall');
});

test('parseCourses lists all Cooper lunch courses', () => {
  const courses = plain(g.parseCourses(fixture('coursesPanel_cooper_lunch.html')));
  assert.strictEqual(courses.length, 17);
  assert.deepStrictEqual(courses[1], { courseOid: '3371', courseName: 'Entree' });
  assert.ok(courses.some(c => c.courseOid === '3419' && c.courseName === 'Station - Yogurt & Fruit'));
});

test('parseItems finds all 185 Lakeside breakfast items', () => {
  assert.strictEqual(g.parseItems(fixture('itemPanel_lakeside_breakfast.html')).length, 185);
});

test('parseItems keeps negative salad-bar ids', () => {
  const items = plain(g.parseItems(fixture('itemPanel_cooper_salad.html')));
  assert.strictEqual(items.length, 61);
  const carrots = items.find(i => i.itemOid === '-4209');
  assert.strictEqual(carrots.itemName, 'Baby Carrots');
});

test('parseItems reads primary and alternate rows with clean names', () => {
  const items = plain(g.parseItems(fixture('itemPanel_cooper_entree.html')));
  assert.deepStrictEqual(items.map(i => i.itemName), ['Corned Beef', 'BBQ Grilled Portobello Steak']);
  assert.strictEqual(items[0].categoryName, null);
});

test('parseItems takes category names from group rows', () => {
  const items = g.parseItems(fixture('itemPanel_lakeside_breakfast.html'));
  assert.strictEqual(items[0].categoryName, 'Entree');
  assert.ok(items.every(i => i.categoryName));
});

test('parseItems reads allergen and diet icon titles in page order', () => {
  const items = plain(g.parseItems(fixture('itemPanel_cooper_salad.html')));
  const tofu = items.find(i => i.itemOid === '-4325');
  assert.deepStrictEqual(tofu.traits.slice(0, 3), ['Soy Allergen', 'Gluten Free Friendly', 'Halal']);
  assert.strictEqual(tofu.itemName, 'Baked Tofu');
  assert.ok(items.some(i => Array.isArray(i.traits) && i.traits.length === 0));
});
