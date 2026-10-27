const test = require('node:test');
const assert = require('node:assert');
const { loadGas, fixture } = require('./load');

const g = loadGas(['Config.js', 'Html.js', 'Parse.js', 'NnClient.js']);
const panels = (id, html) => JSON.stringify({ success: true, panels: [{ id, html }] });

function fakeHttp(routes) {
  const calls = [];
  const fn = req => {
    calls.push(req);
    const key = req.url.replace(/^.*\/oswego/, '') + (req.payload ? '?' + Object.entries(req.payload).map(e => e.join('=')).join('&') : '');
    const r = routes[key];
    if (typeof r === 'function') return r(req);
    return r || { code: 404, headers: {}, body: '' };
  };
  fn.calls = calls;
  return fn;
}

const base = {
  '': { code: 200, headers: { 'Set-Cookie': ['ASP.NET_SessionId=abc; path=/', 'CBORD.netnutrition2=x; path=/'] }, body: '<html></html>' },
  '/Unit/SelectUnitFromUnitsList?unitOid=2': { code: 200, headers: {}, body: panels('menuPanel', fixture('menuPanel_cooper.html')) },
  '/Menu/SelectMenu?menuOid=9527612': { code: 200, headers: {}, body: panels('coursesPanel', fixture('coursesPanel_cooper_lunch.html')) },
  '/Menu/SelectCourse?oid=3371': { code: 200, headers: {}, body: panels('itemPanel', fixture('itemPanel_cooper_entree.html')) },
  '/NutritionDetail/ShowItemNutritionLabel?detailOid=-4209': { code: 200, headers: {}, body: fixture('label_baby_carrots_noingredients.html') },
};

test('client walks unit → menu → course and keeps cookies', () => {
  const http = fakeHttp(base);
  const c = g.createNnClient(http);
  c.start();
  const unit = c.selectUnit('2');
  assert.strictEqual(unit.hallName, 'Cooper Dining Hall');
  assert.strictEqual(unit.menus.length, 10);
  const menu = c.selectMenu('9527612');
  assert.strictEqual(menu.kind, 'courses');
  assert.strictEqual(menu.courses.length, 17);
  assert.strictEqual(c.selectCourse('3371').length, 2);
  assert.ok(c.label('-4209').includes('Baby Carrots'));
  const last = http.calls[http.calls.length - 1];
  assert.ok(last.headers.Cookie.includes('ASP.NET_SessionId=abc'));
  assert.strictEqual(last.headers['X-Requested-With'], 'XMLHttpRequest');
});

test('client throws on empty label body', () => {
  const http = fakeHttp(Object.assign({}, base, { '/NutritionDetail/ShowItemNutritionLabel?detailOid=1': { code: 200, headers: {}, body: '' } }));
  const c = g.createNnClient(http);
  c.start();
  assert.throws(() => c.label('1'), /NN:label/);
});

test('client throws on success:false', () => {
  const http = fakeHttp(Object.assign({}, base, { '/Menu/SelectMenu?menuOid=1': { code: 200, headers: {}, body: '{"success":false,"panels":[]}' } }));
  const c = g.createNnClient(http);
  c.start();
  assert.throws(() => c.selectMenu('1'), /NN:menu/);
});

test('selectMenu with an item panel returns items directly', () => {
  const http = fakeHttp(Object.assign({}, base, { '/Menu/SelectMenu?menuOid=5': { code: 200, headers: {}, body: panels('itemPanel', fixture('itemPanel_cooper_salad.html')) } }));
  const c = g.createNnClient(http);
  c.start();
  const m = c.selectMenu('5');
  assert.strictEqual(m.kind, 'items');
  assert.strictEqual(m.items.length, 61);
});

test('a course without an item panel is empty, not an error', () => {
  const http = fakeHttp(Object.assign({}, base, { '/Menu/SelectCourse?oid=9': { code: 200, headers: {}, body: panels('itemPanel', '') } }));
  const c = g.createNnClient(http);
  c.start();
  assert.strictEqual(c.selectCourse('9').length, 0);
});

test('a menu with neither panel is an empty item list', () => {
  const http = fakeHttp(Object.assign({}, base, { '/Menu/SelectMenu?menuOid=7': { code: 200, headers: {}, body: panels('itemPanel', '') } }));
  const c = g.createNnClient(http);
  c.start();
  const m = c.selectMenu('7');
  assert.strictEqual(m.kind, 'items');
  assert.strictEqual(m.items.length, 0);
});

test('start returns the home page and hours posts the unit', () => {
  const http = fakeHttp(Object.assign({}, base, {
    '': { code: 200, headers: {}, body: '<div id=staticPanel1>hours</div>' },
    '/Unit/GetHoursOfOperationMarkup?unitOid=2': { code: 200, headers: {}, body: '<table>ok</table>' },
  }));
  const c = g.createNnClient(http);
  assert.ok(c.start().includes('staticPanel1'));
  assert.strictEqual(c.hours('2'), '<table>ok</table>');
  assert.strictEqual(http.calls[http.calls.length - 1].method, 'post');
});
