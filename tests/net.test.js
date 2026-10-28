// Runs the page's <script id="net"> block (transport + phone cache) in a vm with fake browser globals.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const NET_SRC = (PAGE.match(/<script id="net">([\s\S]*?)<\/script>/) || [])[1];

function memStorage() {
  const m = {};
  return {
    getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; },
    get length() { return Object.keys(m).length; }, key: i => Object.keys(m)[i] || null, m,
  };
}

function load(opts) {
  const o = opts || {};
  const calls = [];
  const window = {
    localStorage: o.localStorage || memStorage(),
    fetch: o.fetch || ((url, init) => { calls.push({ url, init }); return Promise.resolve({ text: () => Promise.resolve(o.body || '{"ok":true,"data":1}') }); }),
  };
  if (o.google) window.google = o.google;
  Object.assign(window, o.extra || {});
  vm.runInContext(NET_SRC, vm.createContext({ window }));
  return { Net: window.Net, calls, window };
}

test('net block exists', () => { assert.ok(NET_SRC, 'web/index.html needs <script id="net">'); });

test('day is a GET to the Vercel proxy', async () => {
  const { Net, calls } = load();
  await Net.call('apiDay', '2026-10-22');
  assert.ok(calls[0].url.startsWith('/api/read?action=day&args='), calls[0].url);
  assert.deepStrictEqual(JSON.parse(decodeURIComponent(calls[0].url.split('args=')[1])), ['2026-10-22']);
  assert.ok(!calls[0].init || !calls[0].init.method || calls[0].init.method === 'GET');
});

test('ingredients is a GET to the Vercel proxy', async () => {
  const { Net, calls } = load();
  await Net.call('apiIngredients', '2026-10-22', '1', 'Dinner');
  assert.ok(calls[0].url.startsWith(Net.READ_URL + '?action=ingredients&args='));
});

test('write and retired functions no longer exist', async () => {
  const { Net, calls } = load();
  for (const fn of ['apiSavePriorities', 'apiRedoChef', 'apiSetHall', 'start', 'apiMeal', 'apiBootstrap', 'apiDropTables'])
    await assert.rejects(Net.call(fn), /Unknown action/);
  assert.strictEqual(calls.length, 0);
});

test('ok:true unwraps data', async () => {
  const { Net } = load({ body: '{"ok":true,"data":{"x":5}}' });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(await Net.call('apiDay', 'd'))), { x: 5 });
});

test('ok:false rejects with server message', async () => {
  const { Net } = load({ body: '{"ok":false,"error":"Server unavailable"}' });
  await assert.rejects(Net.call('apiDay', 'd'), /Server unavailable/);
});

test('HTML body rejects with Server unavailable', async () => {
  const { Net } = load({ body: '<html><body>Sorry, unable to open the file</body></html>' });
  await assert.rejects(Net.call('apiDay', 'd'), /^Error: Server unavailable$/);
});

test('fetch reject → No connection', async () => {
  const { Net } = load({ fetch: () => Promise.reject(new TypeError('Failed to fetch')) });
  await assert.rejects(Net.call('apiDay', 'd'), /^Error: No connection$/);
});

test('uses google.script.run when present', async () => {
  const seen = [];
  const mk = (ok, fail) => new Proxy({}, { get: (_, k) => {
    if (k === 'withSuccessHandler') return f => mk(f, fail);
    if (k === 'withFailureHandler') return f => mk(ok, f);
    return (...a) => { seen.push([k, a]); ok('gas:' + k); };
  } });
  const { Net, calls } = load({ google: { script: { run: mk() } } });
  assert.strictEqual(await Net.call('apiDay', 'd'), 'gas:apiDay');
  assert.deepStrictEqual(seen[0], ['apiDay', ['d']]);
  assert.strictEqual(calls.length, 0);
});

test('cache round-trips under the fa2: prefix', () => {
  const ls = memStorage();
  const { Net } = load({ localStorage: ls });
  Net.cacheSet('hall', '2');
  assert.ok('fa2:hall' in ls.m);
  assert.strictEqual(Net.cacheGet('hall'), '2');
  assert.strictEqual(Net.cacheGet('missing'), null);
});

test('cache survives throwing localStorage', () => {
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  const { Net } = load({ localStorage: bad });
  assert.strictEqual(Net.cacheGet('hall'), null);
  assert.doesNotThrow(() => Net.cacheSet('hall', '1'));
});

test('cache survives corrupt JSON', () => {
  const ls = memStorage();
  ls.setItem('fa2:day:2026-10-22', '{oops');
  const { Net } = load({ localStorage: ls });
  assert.strictEqual(Net.savedDay('2026-10-22'), null);
});

test('serviceDateNY rolls over at 3 a.m. NY', () => {
  const { Net } = load();
  assert.strictEqual(Net.serviceDateNY(Date.UTC(2026, 9, 23, 6, 59)), '2026-10-22');
  assert.strictEqual(Net.serviceDateNY(Date.UTC(2026, 9, 23, 7, 1)), '2026-10-23');
  assert.strictEqual(Net.serviceDateNY(Date.UTC(2026, 10, 1, 7, 30)), '2026-10-31');
});

const H = 3600000;
const file = (date, complete) => ({ serviceDate: date, complete, meals: {}, hours: { source: 'live', halls: {} } });

test('dayState: complete fresh 4 h, incomplete 15 min, other date none', () => {
  const { Net } = load();
  assert.strictEqual(Net.dayState({ fetchedAt: 0, file: file('2026-10-22', true) }, 4 * H - 1, '2026-10-22'), 'fresh');
  assert.strictEqual(Net.dayState({ fetchedAt: 0, file: file('2026-10-22', true) }, 4 * H, '2026-10-22'), 'stale');
  assert.strictEqual(Net.dayState({ fetchedAt: 0, file: file('2026-10-22', false) }, 15 * 60000 - 1, '2026-10-22'), 'fresh');
  assert.strictEqual(Net.dayState({ fetchedAt: 0, file: file('2026-10-22', false) }, 15 * 60000, '2026-10-22'), 'stale');
  assert.strictEqual(Net.dayState({ fetchedAt: 0, file: file('2026-10-21', true) }, 1, '2026-10-22'), 'none');
  assert.strictEqual(Net.dayState(null, 1, '2026-10-22'), 'none');
  assert.strictEqual(Net.dayState({ fetchedAt: 0 }, 1, '2026-10-22'), 'none');
});

test("yesterday's file is never today after the 3 a.m. rollover", () => {
  const { Net } = load();
  const at0305 = Date.UTC(2026, 9, 23, 7, 5); // 03:05 EDT
  Net.saveDay(file('2026-10-22', true), at0305 - 2 * H);
  const today = Net.serviceDateNY(at0305);
  assert.strictEqual(today, '2026-10-23');
  assert.strictEqual(Net.dayState(Net.savedDay(today), at0305, today), 'none');
});

test('saveDay drops past dates and keeps tomorrow', () => {
  const ls = memStorage();
  const { Net } = load({ localStorage: ls });
  const noon = Date.UTC(2026, 9, 23, 16, 0);
  Net.saveDay(file('2026-10-22', true), noon - 30 * H);
  Net.saveDay(file('2026-10-24', true), noon);
  Net.saveDay(file('2026-10-23', true), noon);
  assert.strictEqual(Net.savedDay('2026-10-22'), null);
  assert.strictEqual(Net.savedDay('2026-10-23').fetchedAt, noon);
  assert.ok(Net.savedDay('2026-10-24'));
  assert.ok(ls.m['fa2:hall'] === undefined);
});

test('throwing localStorage: saveDay/savedDay never throw', () => {
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); }, get length() { throw new Error('x'); } };
  const { Net } = load({ localStorage: bad });
  assert.doesNotThrow(() => Net.saveDay(file('2026-10-22', true), 1));
  assert.strictEqual(Net.savedDay('2026-10-22'), null);
});

test('a hung request times out as No connection', async () => {
  let fire;
  const { Net } = load({
    fetch: (url, init) => new Promise((_, reject) => { init.signal.addEventListener('abort', () => reject(new Error('aborted'))); }),
    extra: { AbortController, setTimeout: (fn, ms) => { fire = { fn, ms }; return 1; }, clearTimeout: () => {} },
  });
  const p = Net.call('apiIngredients', 'd', 'u', 'm');
  assert.strictEqual(fire.ms, 15000);
  fire.fn();
  await assert.rejects(p, /^Error: No connection$/);
});

test('day read waits 30 s before timing out', () => {
  const armed = [];
  const { Net } = load({
    fetch: () => new Promise(() => {}),
    extra: { AbortController, setTimeout: (fn, ms) => { armed.push(ms); return 1; }, clearTimeout: () => {} },
  });
  Net.call('apiDay', '2026-10-30');
  Net.call('apiIngredients', '2026-10-30', '2', 'Dinner');
  assert.deepStrictEqual(armed, [30000, 15000]);
});

test('phone remembers the last hall', () => {
  const ls = memStorage();
  const { Net } = load({ localStorage: ls });
  assert.strictEqual(Net.lastHall(), null);
  Net.rememberHall('2');
  assert.strictEqual(Net.lastHall(), '2');
});

test('only a file for the current service day may become the boot file', () => {
  const { Net } = load();
  const at0305 = Date.UTC(2026, 9, 23, 7, 5);
  assert.strictEqual(Net.isToday('2026-10-22', at0305), false);
  assert.strictEqual(Net.isToday('2026-10-23', at0305), true);
});

test('dayState: a saved file from before hall hours is stale, so phones refetch once', () => {
  const { Net } = load();
  const old = { serviceDate: '2026-10-22', complete: true, meals: {} };
  assert.strictEqual(Net.dayState({ fetchedAt: 0, file: old }, 1, '2026-10-22'), 'stale');
});

test('apiStatus reads through the proxy', async () => {
  const calls = [];
  const { Net } = load({ fetch: url => { calls.push(url); return Promise.resolve({ text: () => Promise.resolve('{"ok":true,"data":{"at":1,"units":{}}}') }); } });
  await Net.call('apiStatus');
  assert.ok(calls[0].startsWith('/api/read?action=status&args='));
});

test('saveDay clears data saved under the old fa1: prefix', () => {
  const ls = memStorage();
  ls.setItem('fa1:day:2026-10-23', '{"fetchedAt":1,"file":{}}');
  const { Net } = load({ localStorage: ls });
  Net.saveDay(file('2026-10-23', true), Date.UTC(2026, 9, 23, 16, 0));
  assert.strictEqual(ls.m['fa1:day:2026-10-23'], undefined);
  assert.ok(ls.m['fa2:day:2026-10-23']);
});

// Review #4: during the deploy the backend may still send the old {oid: text} ingredients shape.
test('ingredients payload is read in both the new {i, l} and the old {oid: text} shape', () => {
  const { Net } = load();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(Net.ingredientsShape({ i: { a: 'x' }, l: { a: { sg: 1 } } }))), { i: { a: 'x' }, l: { a: { sg: 1 } } });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(Net.ingredientsShape({ a: 'x', b: 'y' }))), { i: { a: 'x', b: 'y' }, l: {} });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(Net.ingredientsShape(null))), { i: {}, l: {} });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(Net.ingredientsShape({ i: 'oops' }))), { i: {}, l: {} });
});
