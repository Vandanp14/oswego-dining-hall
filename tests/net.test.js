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
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, m };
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

test('GET read action builds ?action=meal&args=', async () => {
  const { Net, calls } = load();
  await Net.call('apiMeal', '2026-10-22', '1', 'Dinner');
  const u = new URL(calls[0].url);
  assert.strictEqual(u.origin + u.pathname, Net.API_URL);
  assert.strictEqual(u.searchParams.get('action'), 'meal');
  assert.deepStrictEqual(JSON.parse(u.searchParams.get('args')), ['2026-10-22', '1', 'Dinner']);
  assert.ok(!calls[0].init || !calls[0].init.method || calls[0].init.method === 'GET');
});

test('start is a GET read', async () => {
  const { Net, calls } = load();
  await Net.call('start');
  assert.strictEqual(new URL(calls[0].url).searchParams.get('action'), 'start');
});

test('write uses POST text/plain', async () => {
  const { Net, calls } = load();
  await Net.call('apiSetHall', '2');
  assert.strictEqual(calls[0].url, Net.API_URL);
  assert.strictEqual(calls[0].init.method, 'POST');
  assert.strictEqual(calls[0].init.headers['Content-Type'], 'text/plain;charset=utf-8');
  assert.deepStrictEqual(JSON.parse(calls[0].init.body), { action: 'setHall', args: ['2'] });
});

test('ok:true unwraps data', async () => {
  const { Net } = load({ body: '{"ok":true,"data":{"x":5}}' });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(await Net.call('apiBootstrap'))), { x: 5 });
});

test('ok:false rejects with server message', async () => {
  const { Net } = load({ body: '{"ok":false,"error":"Unknown hall"}' });
  await assert.rejects(Net.call('apiSetHall', 'x'), /Unknown hall/);
});

test('HTML body rejects with Server unavailable', async () => {
  const { Net } = load({ body: '<html><body>Sorry, unable to open the file</body></html>' });
  await assert.rejects(Net.call('apiMeal', 'a', 'b', 'c'), /^Error: Server unavailable$/);
});

test('fetch reject → No connection', async () => {
  const { Net } = load({ fetch: () => Promise.reject(new TypeError('Failed to fetch')) });
  await assert.rejects(Net.call('start'), /^Error: No connection$/);
});

test('unknown function rejects', async () => {
  const { Net } = load();
  await assert.rejects(Net.call('apiDropTables'), /Unknown action/);
});

test('uses google.script.run when present', async () => {
  const seen = [];
  const mk = (ok, fail) => new Proxy({}, { get: (_, k) => {
    if (k === 'withSuccessHandler') return f => mk(f, fail);
    if (k === 'withFailureHandler') return f => mk(ok, f);
    return (...a) => { seen.push([k, a]); ok('gas:' + k); };
  } });
  const { Net, calls } = load({ google: { script: { run: mk() } } });
  assert.strictEqual(await Net.call('apiMeal', 'd', 'u', 'm'), 'gas:apiMeal');
  assert.strictEqual(await Net.call('start'), 'gas:apiStart');
  assert.deepStrictEqual(seen[0], ['apiMeal', ['d', 'u', 'm']]);
  assert.strictEqual(calls.length, 0);
});

test('cache round-trips under the fa1: prefix', () => {
  const ls = memStorage();
  const { Net } = load({ localStorage: ls });
  Net.cacheSet('start', { a: 1 });
  assert.ok('fa1:start' in ls.m);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(Net.cacheGet('start'))), { a: 1 });
  assert.strictEqual(Net.cacheGet('missing'), null);
});

test('cache survives throwing localStorage', () => {
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  const { Net } = load({ localStorage: bad });
  assert.strictEqual(Net.cacheGet('start'), null);
  assert.doesNotThrow(() => Net.cacheSet('start', { a: 1 }));
});

test('cache survives corrupt JSON', () => {
  const ls = memStorage();
  ls.setItem('fa1:start', '{oops');
  const { Net } = load({ localStorage: ls });
  assert.strictEqual(Net.cacheGet('start'), null);
});

test('serviceDateNY rolls over at 3 a.m. NY', () => {
  const { Net } = load();
  assert.strictEqual(Net.serviceDateNY(Date.UTC(2026, 9, 23, 6, 59)), '2026-10-22');
  assert.strictEqual(Net.serviceDateNY(Date.UTC(2026, 9, 23, 7, 1)), '2026-10-23');
  assert.strictEqual(Net.serviceDateNY(Date.UTC(2026, 10, 1, 7, 30)), '2026-10-31');
});

test('cached start from another service day is ignored', () => {
  const { Net } = load();
  const now = Date.UTC(2026, 9, 23, 16, 0);
  assert.strictEqual(Net.freshStart({ boot: { serviceDate: '2026-10-22' } }, now), null);
  assert.strictEqual(Net.freshStart(null, now), null);
  const ok = { boot: { serviceDate: '2026-10-23' } };
  assert.strictEqual(Net.freshStart(ok, now), ok);
});

test('a hung request times out as No connection', async () => {
  let fire;
  const { Net } = load({
    fetch: (url, init) => new Promise((_, reject) => { init.signal.addEventListener('abort', () => reject(new Error('aborted'))); }),
    extra: { AbortController, setTimeout: (fn, ms) => { fire = { fn, ms }; return 1; }, clearTimeout: () => {} },
  });
  const p = Net.call('start');
  assert.ok(fire && fire.ms >= 10000 && fire.ms <= 20000, 'timeout armed');
  fire.fn();
  await assert.rejects(p, /^Error: No connection$/);
});

test('phone remembers the last hall', () => {
  const ls = memStorage();
  const { Net } = load({ localStorage: ls });
  assert.strictEqual(Net.lastHall(), null);
  Net.rememberHall('2');
  assert.strictEqual(Net.lastHall(), '2');
});

test('Chef redo waits long enough for Gemini fallbacks', async () => {
  const armed = [];
  const { Net } = load({
    fetch: () => new Promise(() => {}),
    extra: { AbortController, setTimeout: (fn, ms) => { armed.push(ms); return 1; }, clearTimeout: () => {} },
  });
  Net.call('apiRedoChef', '2026-10-30', '2', 'Dinner');
  Net.call('apiMeal', '2026-10-30', '2', 'Dinner');
  assert.ok(armed[0] >= 60000, 'redo timeout ' + armed[0] + 'ms is shorter than a slow Chef run (~25s)');
  assert.ok(armed[1] <= 20000, 'reads keep the short timeout');
});
