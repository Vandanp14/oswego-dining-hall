const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');
const { memStore } = require('./memStore');

const g = loadGas(['Allergen.js', 'Config.js', 'Html.js', 'Hours.js', 'Table.js', 'Rank.js', 'ServiceDay.js', 'ChefLogic.js', 'Gemini.js', 'Chef.js', 'Api.js', 'Snapshot.js']);
const plain = v => JSON.parse(JSON.stringify(v));

function bootStore(lastUnit) {
  const runs = ['Breakfast', 'Lunch', 'Dinner'].map(m => ({ scopeKey: '2026-10-22|1|' + m, menuDate: '2026-10-22', unitOid: '1', mealName: m, complete: true, updatedAt: 1 }));
  const s = memStore({ Runs: runs });
  if (lastUnit) s.setProp('LAST_UNIT', lastUnit);
  return s;
}

test('pickMeal_ chooses the current meal and wraps after midnight', () => {
  const meals = ['Breakfast', 'Lunch', 'Dinner'];
  const pick = m => g.pickMeal_(meals, m, g.CONFIG.mealEnds, 180);
  assert.strictEqual(pick(600), 'Breakfast');
  assert.strictEqual(pick(700), 'Lunch');
  assert.strictEqual(pick(1300), 'Dinner');
  assert.strictEqual(pick(60), 'Dinner');
  assert.strictEqual(g.pickMeal_([], 600, g.CONFIG.mealEnds, 180), null);
});

test('routeApi_ wraps results and errors', () => {
  const impl = { echo: (a, b) => [a, b], boom: () => { throw new Error('bad'); } };
  assert.deepStrictEqual(plain(g.routeApi_('echo', [1, 2], impl)), { ok: true, data: [1, 2] });
  assert.deepStrictEqual(plain(g.routeApi_('boom', [], impl)), { ok: false, error: 'bad' });
  assert.deepStrictEqual(plain(g.routeApi_('nope', [], impl)), { ok: false, error: 'Unknown action' });
  assert.deepStrictEqual(plain(g.routeApi_('echo', 'x', impl)), { ok: false, error: 'Bad args' });
});

test('apiStartImpl_ uses the remembered hall and current meal', () => {
  const boot = g.apiBootstrapImpl_(bootStore('1'), { iso: '2026-10-22', minutes: 1000 });
  const calls = [];
  const r = g.apiStartImpl_(boot, (d, u, m) => { calls.push([d, u, m]); return { spy: true }; });
  assert.deepStrictEqual(calls, [['2026-10-22', '1', 'Dinner']]);
  assert.strictEqual(r.unitOid, '1');
  assert.strictEqual(r.mealName, 'Dinner');
  assert.deepStrictEqual(plain(r.meal), { spy: true });
  assert.strictEqual(r.boot, boot);
});

test('apiStartImpl_ falls back to first hall when lastUnit unknown', () => {
  const boot = g.apiBootstrapImpl_(bootStore('99'), { iso: '2026-10-22', minutes: 700 });
  const r = g.apiStartImpl_(boot, () => ({}));
  assert.strictEqual(r.unitOid, boot.halls[0].unitOid);
});

test('apiStartImpl_ returns meal null when the hall has no meals', () => {
  const boot = g.apiBootstrapImpl_(bootStore('2'), { iso: '2026-10-22', minutes: 700 });
  let called = false;
  const r = g.apiStartImpl_(boot, () => { called = true; return {}; });
  assert.strictEqual(r.unitOid, '2');
  assert.strictEqual(r.meal, null);
  assert.strictEqual(r.mealName, null);
  assert.strictEqual(called, false);
});

test('GET reads route with JSON args', () => {
  const impl = { meal: (d, u, m) => d + u + m };
  assert.deepStrictEqual(plain(g.handleGet_({ action: 'meal', args: '["2026-10-22","1","Dinner"]' }, impl)), { ok: true, data: '2026-10-221Dinner' });
  assert.deepStrictEqual(plain(g.handleGet_({ action: 'bootstrap' }, { bootstrap: function () { return arguments.length; } })), { ok: true, data: 0 });
});

test('GET cannot call write actions', () => {
  assert.deepStrictEqual(plain(g.handleGet_({ action: 'setHall', args: '["1"]' }, { setHall: () => 'x' })), { ok: false, error: 'Use POST' });
  assert.deepStrictEqual(plain(g.handleGet_({ action: 'meal', args: '{bad' }, { meal: () => 1 })), { ok: false, error: 'Bad request' });
});

test('POST routes writes and rejects bad bodies', () => {
  const impl = { setHall: u => 'hall ' + u };
  assert.deepStrictEqual(plain(g.handlePost_('{"action":"setHall","args":["2"]}', impl)), { ok: true, data: 'hall 2' });
  assert.deepStrictEqual(plain(g.handlePost_('not json', impl)), { ok: false, error: 'Bad request' });
  assert.deepStrictEqual(plain(g.handlePost_('', impl)), { ok: false, error: 'Bad request' });
});

test('API_ACTIONS_ exposes exactly the public actions', () => {
  assert.deepStrictEqual(Object.keys(g.API_ACTIONS_).sort(), ['bootstrap', 'day', 'ingredients', 'meal', 'start', 'status']);
});

test('day is a GET read', () => {
  assert.deepStrictEqual(plain(g.handleGet_({ action: 'day', args: '["2026-10-22"]' }, { day: d => ({ d }) })), { ok: true, data: { d: '2026-10-22' } });
});

test('POST of a former write action is Unknown action', () => {
  for (const a of ['savePriorities', 'setHall', 'redoChef'])
    assert.deepStrictEqual(plain(g.handlePost_(JSON.stringify({ action: a, args: [] }))), { ok: false, error: 'Unknown action' });
});
