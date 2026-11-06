// Runs the page's <script id="menu"> block (pure Menu-tab helpers) in a vm.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const SRC = (PAGE.match(/<script id="menu">([\s\S]*?)<\/script>/) || [])[1];
const window = {};
if (SRC) vm.runInContext(SRC, vm.createContext({ window }));
const Menu = window.Menu;
const plain = v => JSON.parse(JSON.stringify(v));

const it = (n, s, p) => ({ itemName: n, categoryName: s, proteinG: p, caloriesKcal: 100 });
const ITEMS = [it('Fries', 'Grill', 3), it('Turkey Burger', 'Grill', 28), it('Veggie Burger', 'Grill', 12), it('Tofu', 'Entree', 16),
  it('Chicken', 'Entree', 42), it('A', 'Salad', 1), it('B', 'Salad', 6), it('C', 'Salad', 2), it('D', 'Salad', null), it('E', 'Salad', 4),
  it('F', 'Salad', 5), it('Mystery', '', 9)];
const ORDER = ['Entree', 'Grill', 'Salad'];

test('menu block exists', () => { assert.ok(SRC, 'web/index.html needs <script id="menu">'); });

test('stations in payload order, Other last, protein desc', () => {
  const s = Menu.sections(ITEMS, ORDER, '', {});
  assert.deepStrictEqual(plain(s.map(x => x.name)), ['Entree', 'Grill', 'Salad', 'Other']);
  assert.deepStrictEqual(plain(s[1].items.map(x => x.itemName)), ['Turkey Burger', 'Veggie Burger', 'Fries']);
});

test('big station shows top 5 then hidden count; open shows all', () => {
  const closed = Menu.sections(ITEMS, ORDER, '', {}).find(x => x.name === 'Salad');
  assert.strictEqual(closed.total, 6);
  assert.strictEqual(closed.items.length, 5);
  assert.strictEqual(closed.hidden, 1);
  assert.strictEqual(closed.items[4].itemName, 'A');
  const open = Menu.sections(ITEMS, ORDER, '', { Salad: true }).find(x => x.name === 'Salad');
  assert.strictEqual(open.items.length, 6);
  assert.strictEqual(open.hidden, 0);
});

test('a station of exactly 5 shows all with nothing hidden', () => {
  const five = [1, 2, 3, 4, 5].map(i => it('I' + i, 'Deli', i));
  const s = Menu.sections(five, ['Deli'], '', {})[0];
  assert.strictEqual(s.items.length, 5);
  assert.strictEqual(s.hidden, 0);
});

test('search filters across stations and drops empty ones', () => {
  const s = Menu.sections(ITEMS, ORDER, 'BURGER', {});
  assert.deepStrictEqual(plain(s.map(x => [x.name, x.total])), [['Grill', 2]]);
});

test('empty meal gives no sections', () => { assert.deepStrictEqual(plain(Menu.sections([], [], '', {})), []); });

test('stations missing from the payload order still appear, before Other', () => {
  const s = Menu.sections([it('X', 'Deli', 5), it('Y', '', 1), it('Z', 'Entree', 2)], ['Entree'], '', {});
  assert.deepStrictEqual(plain(s.map(x => x.name)), ['Entree', 'Deli', 'Other']);
});

test('items fall back to courseName for their station', () => {
  const s = Menu.sections([{ itemName: 'Q', courseName: 'Soup', proteinG: 1 }], [], '', {});
  assert.strictEqual(s[0].name, 'Soup');
});

test('proteinPer100 gives one decimal, and nothing without real numbers', () => {
  assert.strictEqual(Menu.proteinPer100({ proteinG: 30, caloriesKcal: 200 }), 15);
  assert.strictEqual(Menu.proteinPer100({ proteinG: 31, caloriesKcal: 399 }), 7.8);
  for (const it of [{ proteinG: 0, caloriesKcal: 200 }, { proteinG: 30, caloriesKcal: 0 }, { proteinG: null, caloriesKcal: 200 }, { proteinG: 30 }, {}]) assert.strictEqual(Menu.proteinPer100(it), null);
});

test('stationLabel drops the data source prefix for display only', () => {
  assert.strictEqual(Menu.stationLabel('Station - Toast'), 'Toast');
  assert.strictEqual(Menu.stationLabel('station-Yogurt & Fruit'), 'Yogurt & Fruit');
  assert.strictEqual(Menu.stationLabel('Grill Station'), 'Grill Station');
  assert.strictEqual(Menu.stationLabel('Station'), 'Station');
});
