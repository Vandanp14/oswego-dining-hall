// Runs the page's <script id="net"> and <script id="my-plate"> blocks and exercises the temporary plate lifecycle with fake storage.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const block = id => (PAGE.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>')) || [])[1];
const window = {};
const context = vm.createContext({ window, Intl, Date });
vm.runInContext(block('net'), context);
vm.runInContext(block('my-plate'), context);
const P = window.MyPlate;
const serviceDate = window.Net.serviceDateNY;
const plain = v => JSON.parse(JSON.stringify(v));

const KEY = 'fa2:my-plate:v1';
const at = iso => Date.parse(iso);
const NOV2 = at('2026-11-02T16:00:00Z');

function memory(initial) {
  const m = new Map(initial ? [[KEY, initial]] : []);
  return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } };
}
const session = storage => P.createSession({ storage, serviceDate });

const food = (id, over) => P.snapshot(Object.assign({ itemOid: String(id), itemName: 'Food ' + id, categoryName: 'Grill', servingText: '1 cup', caloriesKcal: 100, proteinG: 10, totalCarbsG: 5, fiberG: 1, fatG: 2,
  allergens: [], ingredientStatus: 'ok', beefStatus: 'clear', nutritionStatus: 'ok', status: 'ok' }, over), 1, 5);
const plateFor = (created, scope, items) => (items || [food(1)]).reduce((pl, e) => P.add(pl, e, { scope: scope || created + '|1|Lunch', hallName: 'Lakeside', createdServiceDate: created }).plate, null);

test('a valid plate restores across two sessions on the same service date', () => {
  const store = memory();
  const a = session(store);
  const pl = plateFor('2026-11-02');
  const w = a.write(pl, NOV2);
  assert.strictEqual(w.persistence, 'session');
  assert.strictEqual(w.notice, null);
  assert.deepStrictEqual(plain(w.plate), plain(pl));
  const b = session(store).read(NOV2);
  assert.deepStrictEqual(plain(b.plate), plain(pl));
  assert.strictEqual(b.persistence, 'session');
  assert.strictEqual(b.notice, null);
});

test('reads hand back copies, so callers cannot change live state', () => {
  const s = session(memory());
  s.write(plateFor('2026-11-02'), NOV2);
  s.read(NOV2).plate.items[0].servings = 5;
  assert.strictEqual(s.read(NOV2).plate.items[0].servings, 1);
});

test('only whitelisted fields are persisted or restored', () => {
  const store = memory();
  const s = session(store);
  const pl = plainWith(plateFor('2026-11-02'), { junk: 'x' });
  pl.items[0].junk = 'y';
  pl.items[0].nutrition.junk = 'z';
  s.write(pl, NOV2);
  const saved = JSON.parse(store.getItem(KEY));
  assert.ok(!('junk' in saved) && !('junk' in saved.items[0]) && !('junk' in saved.items[0].nutrition));
  const b = session(memory(JSON.stringify(pl))).read(NOV2).plate;
  assert.ok(b && !('junk' in b) && !('junk' in b.items[0]));
});
function plainWith(v, extra) { return Object.assign(plain(v), extra); }

test('expiry uses the creation service day, even for a tomorrow-menu plate', () => {
  const pl = plateFor('2026-11-02', '2026-11-03|1|Lunch');
  const store = memory();
  const s = session(store);
  s.write(pl, NOV2);
  const before = s.read(at('2026-11-03T07:59:59Z'));
  assert.ok(before.plate);
  const after = s.read(at('2026-11-03T08:00:00Z'));
  assert.strictEqual(after.plate, null);
  assert.strictEqual(after.notice, 'expired');
  assert.strictEqual(store.getItem(KEY), null, 'expired snapshot is removed');
  const fresh = session(memory(JSON.stringify(pl))).read(at('2026-11-03T08:00:00Z'));
  assert.strictEqual(fresh.plate, null);
  assert.strictEqual(fresh.notice, 'expired');
});

test('expired notice is reported once', () => {
  const s = session(memory());
  s.write(plateFor('2026-11-02'), NOV2);
  assert.strictEqual(s.read(at('2026-11-03T08:00:00Z')).notice, 'expired');
  assert.strictEqual(s.read(at('2026-11-03T08:00:01Z')).notice, null);
});

test('fall-back and spring-forward days expire at 3 a.m. Eastern', () => {
  const fall = session(memory());
  fall.write(plateFor('2026-10-31'), at('2026-10-31T16:00:00Z'));
  assert.ok(fall.read(at('2026-11-01T07:59:59Z')).plate);
  assert.strictEqual(fall.read(at('2026-11-01T08:00:00Z')).plate, null);
  const spring = session(memory());
  spring.write(plateFor('2026-03-07'), at('2026-03-07T16:00:00Z'));
  assert.ok(spring.read(at('2026-03-08T06:59:59Z')).plate);
  assert.strictEqual(spring.read(at('2026-03-08T07:00:00Z')).plate, null);
});

test('a write that arrives after the rollover cannot save the old plate', () => {
  const store = memory();
  const s = session(store);
  const w = s.write(plateFor('2026-11-02'), at('2026-11-03T08:00:00Z'));
  assert.strictEqual(w.plate, null);
  assert.strictEqual(w.notice, 'expired');
  assert.strictEqual(store.getItem(KEY), null);
});

test('malformed stored plates are discarded whole', () => {
  const good = () => plain(plateFor('2026-11-02', null, [food(1), food(2)]));
  const mut = fn => { const p = good(); fn(p); return JSON.stringify(p); };
  const cases = {
    'corrupt JSON': '{nope',
    'not an object': '[]',
    'version 2': mut(p => { p.version = 2; }),
    'future creation date': mut(p => { p.createdServiceDate = '2026-11-03'; }),
    'impossible calendar date': mut(p => { p.createdServiceDate = '2026-02-30'; }),
    'bad scope': mut(p => { p.scope = '2026-11-02|1'; }),
    'long hall': mut(p => { p.hallName = 'h'.repeat(201); }),
    'duplicate IDs': mut(p => { p.items[1].itemOid = p.items[0].itemOid; }),
    'empty items': mut(p => { p.items = []; }),
    '31 items': mut(p => { p.items = Array.from({ length: 31 }, (_, i) => Object.assign({}, p.items[0], { itemOid: String(i) })); }),
    'bad status': mut(p => { p.items[0].status = 5; }),
    'markup status': mut(p => { p.items[0].beefStatus = '<script>'; }),
    'bad list': mut(p => { p.items[0].allergens = 'Milk'; }),
    'bad list entry': mut(p => { p.items[0].allergens = [1]; }),
    'long list': mut(p => { p.items[0].diet = Array(41).fill('x'); }),
    'long list string': mut(p => { p.items[0].diet = ['x'.repeat(101)]; }),
    'long name': mut(p => { p.items[0].itemName = 'n'.repeat(301); }),
    'empty name': mut(p => { p.items[0].itemName = ''; }),
    'bad id': mut(p => { p.items[0].itemOid = 'abc'; }),
    'negative nutrient': mut(p => { p.items[0].nutrition.proteinG = -1; }),
    'string nutrient': mut(p => { p.items[0].nutrition.fatG = '2'; }),
    'absent nutrient': mut(p => { delete p.items[0].nutrition.fatG; }),
    'net carbs disagree': mut(p => { p.items[0].nutrition.netCarbsG = 99; }),
    'servings step': mut(p => { p.items[0].servings = 0.75; }),
    'bad capture time': mut(p => { p.items[0].sourceUpdatedAt = -1; }),
    '48,001 characters': JSON.stringify(good()).replace(/}$/, ' '.repeat(48001 - JSON.stringify(good()).length) + '}'),
  };
  assert.strictEqual(cases['48,001 characters'].length, 48001);
  Object.keys(cases).forEach(name => {
    const store = memory(cases[name]);
    const r = session(store).read(NOV2);
    assert.strictEqual(r.plate, null, name);
    assert.strictEqual(r.notice, 'invalid', name);
    assert.strictEqual(store.getItem(KEY), null, name + ' is removed');
  });
});

test('an exact 48,000-character snapshot and explicit nulls are accepted', () => {
  const p = plateFor('2026-11-02', null, [P.snapshot({ itemOid: '-7', itemName: 'No data' }, 1, 0)]);
  assert.strictEqual(p.items[0].nutrition.proteinG, null);
  assert.deepStrictEqual(plain(session(memory(JSON.stringify(p))).read(NOV2).plate), plain(p));
  const s = JSON.stringify(p);
  const exact = s.replace(/}$/, ' '.repeat(48000 - s.length) + '}');
  assert.strictEqual(exact.length, 48000);
  assert.ok(session(memory(exact)).read(NOV2).plate);
});

test('tomorrow menu dates are structurally valid', () => {
  const p = plateFor('2026-11-02', '2026-11-03|1|Lunch');
  assert.ok(session(memory(JSON.stringify(p))).read(NOV2).plate);
});

test('an invalid write leaves live state unchanged', () => {
  const store = memory();
  const s = session(store);
  const pl = plateFor('2026-11-02');
  s.write(pl, NOV2);
  const saved = store.getItem(KEY);
  const big = plain(pl);
  big.items[0].diet = Array(41).fill('x');
  const r = s.write(big, NOV2);
  assert.strictEqual(r.notice, 'invalid');
  assert.deepStrictEqual(plain(r.plate), plain(pl));
  assert.strictEqual(store.getItem(KEY), saved);
});

test('a write over the serialized limit is refused', () => {
  const huge = Array.from({ length: 30 }, (_, i) => food(i + 1, { itemName: 'n'.repeat(300), allergens: Array(40).fill('a'.repeat(100)) }));
  const pl = huge.reduce((p, e) => P.add(p, e, { scope: '2026-11-02|1|Lunch', hallName: 'L', createdServiceDate: '2026-11-02' }).plate, null);
  assert.ok(JSON.stringify(pl).length > 48000);
  const r = session(memory()).write(pl, NOV2);
  assert.strictEqual(r.plate, null);
  assert.strictEqual(r.notice, 'invalid');
});

test('getItem throwing still calculates in memory', () => {
  const store = memory();
  store.getItem = () => { throw new Error('denied'); };
  const s = session(store);
  const r = s.read(NOV2);
  assert.strictEqual(r.plate, null);
  assert.strictEqual(r.persistence, 'memory');
  assert.strictEqual(r.notice, 'storage');
});

test('setItem throwing keeps the live plate in memory', () => {
  const store = memory();
  store.setItem = () => { throw new Error('quota'); };
  const s = session(store);
  const pl = plateFor('2026-11-02');
  const r = s.write(pl, NOV2);
  assert.deepStrictEqual(plain(r.plate), plain(pl));
  assert.strictEqual(r.persistence, 'memory');
  assert.strictEqual(r.notice, 'storage');
  assert.deepStrictEqual(plain(s.read(NOV2).plate), plain(pl));
});

test('clear stays clear when removeItem throws', () => {
  const store = memory();
  const s = session(store);
  s.write(plateFor('2026-11-02'), NOV2);
  store.removeItem = () => { throw new Error('denied'); };
  const r = s.clear(NOV2);
  assert.strictEqual(r.plate, null);
  assert.strictEqual(r.notice, 'storage');
  assert.strictEqual(s.read(NOV2).plate, null, 'the failed deletion is not restored this page session');
  assert.ok(store.m.has(KEY), 'fake storage still holds the old snapshot');
});

test('expiry still clears memory when removeItem throws', () => {
  const store = memory();
  const s = session(store);
  s.write(plateFor('2026-11-02'), NOV2);
  store.removeItem = () => { throw new Error('denied'); };
  assert.strictEqual(s.read(at('2026-11-03T08:00:00Z')).plate, null);
  assert.strictEqual(s.read(at('2026-11-03T08:00:01Z')).plate, null);
});

test('null storage calculates normally with a storage notice', () => {
  const s = session(null);
  const pl = plateFor('2026-11-02');
  const r = s.write(pl, NOV2);
  assert.deepStrictEqual(plain(r.plate), plain(pl));
  assert.strictEqual(r.persistence, 'memory');
  assert.strictEqual(r.notice, 'storage');
  assert.strictEqual(s.clear(NOV2).plate, null);
});

test('writing null clears the plate', () => {
  const store = memory();
  const s = session(store);
  s.write(plateFor('2026-11-02'), NOV2);
  const r = s.write(null, NOV2);
  assert.strictEqual(r.plate, null);
  assert.strictEqual(r.notice, null);
  assert.strictEqual(store.getItem(KEY), null);
});
