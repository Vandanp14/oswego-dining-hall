// The Vercel read proxy in api/read.js: allowlist, CDN cache headers, upstream failure handling.
const test = require('node:test');
const assert = require('node:assert');
const proxy = require('../api/read.js');

function res() {
  const r = { headers: {}, statusCode: 200, body: '' };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = b => { r.body = b; };
  return r;
}
const up = body => async () => ({ ok: true, text: async () => body });
const DAY = { method: 'GET', query: { action: 'day', args: '["2026-10-22"]' } };

test('only day and ingredients are forwarded', () => {
  assert.ok(proxy.upstreamUrl({ action: 'day', args: '["2026-10-22"]' }).startsWith(proxy.EXEC_URL + '?action=day&args='));
  assert.ok(proxy.upstreamUrl({ action: 'ingredients', args: '["2026-10-22","1","Dinner"]' }));
  for (const q of [{ action: 'savePriorities', args: '[]' }, { action: 'redoChef', args: '[]' }, { action: 'setHall', args: '["1"]' },
    { action: 'day', args: 'nope' }, { action: 'day', args: '{"a":1}' }, { action: 'day', args: '[1]' },
    { action: 'day', args: JSON.stringify(['x'.repeat(41)]) }, { action: 'day', args: '["a","b","c","d"]' }, {}])
    assert.strictEqual(proxy.upstreamUrl(q), null, JSON.stringify(q));
});

test('write or junk request is 400 and never fetched', async () => {
  let called = false;
  const r = res();
  await proxy({ method: 'GET', query: { action: 'setHall', args: '["1"]' } }, r, async () => { called = true; });
  assert.strictEqual(r.statusCode, 400);
  assert.strictEqual(called, false);
  assert.deepStrictEqual(JSON.parse(r.body), { ok: false, error: 'Bad request' });
  assert.strictEqual(r.headers['cdn-cache-control'], 'no-store');
});

test('non-GET is 405', async () => {
  const r = res();
  await proxy({ method: 'POST', query: DAY.query }, r, async () => { throw new Error('no'); });
  assert.strictEqual(r.statusCode, 405);
});

test('complete day is CDN-cached 5 min, incomplete 60 s, errors never', () => {
  assert.strictEqual(proxy.cdnHeaderFor({ ok: true, data: { complete: true } }), 's-maxage=300, stale-while-revalidate=3600');
  assert.strictEqual(proxy.cdnHeaderFor({ ok: true, data: { A: 'x' } }), 's-maxage=300, stale-while-revalidate=3600');
  assert.strictEqual(proxy.cdnHeaderFor({ ok: true, data: { complete: false } }), 's-maxage=60');
  assert.strictEqual(proxy.cdnHeaderFor({ ok: false, error: 'x' }), 'no-store');
  assert.strictEqual(proxy.cdnHeaderFor(null), 'no-store');
});

test('HTML from Apps Script becomes 502 ok:false no-store', async () => {
  const r = res();
  await proxy(DAY, r, up('<html>Service invoked too many times</html>'));
  assert.strictEqual(r.statusCode, 502);
  assert.deepStrictEqual(JSON.parse(r.body), { ok: false, error: 'Server unavailable' });
  assert.strictEqual(r.headers['cdn-cache-control'], 'no-store');
});

test('upstream network failure becomes 502 no-store', async () => {
  const r = res();
  await proxy(DAY, r, async () => { throw new Error('ECONNRESET'); });
  assert.strictEqual(r.statusCode, 502);
  assert.strictEqual(r.headers['cdn-cache-control'], 'no-store');
});

test('ok:false from Apps Script passes through but is not cached', async () => {
  const r = res();
  await proxy(DAY, r, up('{"ok":false,"error":"Unknown action"}'));
  assert.strictEqual(r.statusCode, 200);
  assert.strictEqual(r.headers['cdn-cache-control'], 'no-store');
});

test('good upstream body passes through unchanged with cache headers', async () => {
  const body = '{"ok":true,"data":{"complete":true}}';
  const r = res();
  let url;
  await proxy(DAY, r, async u => { url = u; return { ok: true, text: async () => body }; });
  assert.strictEqual(url, proxy.upstreamUrl(DAY.query));
  assert.strictEqual(r.statusCode, 200);
  assert.strictEqual(r.body, body);
  assert.strictEqual(r.headers['content-type'], 'application/json');
  assert.strictEqual(r.headers['cache-control'], 'no-cache');
  assert.strictEqual(r.headers['cdn-cache-control'], 's-maxage=300, stale-while-revalidate=3600');
});

test('proxy targets the one Apps Script deployment the project updates', () => {
  const agents = require('fs').readFileSync(require('path').join(__dirname, '..', 'AGENTS.md'), 'utf8');
  const id = proxy.EXEC_URL.match(/\/s\/([^/]+)\/exec$/)[1];
  assert.ok(agents.includes('clasp deploy -i ' + id));
});

test('day needs exactly one YYYY-MM-DD; ingredients needs date, numeric hall and a meal name', () => {
  for (const q of [{ action: 'day', args: '["x"]' }, { action: 'day', args: '["2026-10-23 "]' }, { action: 'day', args: '[]' },
    { action: 'day', args: '["2026-10-23","x"]' }, { action: 'ingredients', args: '["2026-10-23","x","Dinner"]' },
    { action: 'ingredients', args: '["2026-10-23","1","<script>"]' }, { action: 'ingredients', args: '["2026-10-23","1"]' }])
    assert.strictEqual(proxy.upstreamUrl(q), null, JSON.stringify(q));
  assert.ok(proxy.upstreamUrl({ action: 'ingredients', args: '["2026-10-23","2","Late Night"]' }));
});

test('extra query keys are rejected so the CDN cache cannot be bypassed', () => {
  assert.strictEqual(proxy.upstreamUrl({ action: 'day', args: '["2026-10-23"]', _: '123' }), null);
});

test('status takes no args and is CDN-cached 60 s', () => {
  assert.ok(proxy.upstreamUrl({ action: 'status', args: '[]' }).startsWith(proxy.EXEC_URL + '?action=status&args='));
  assert.strictEqual(proxy.upstreamUrl({ action: 'status', args: '["x"]' }), null);
  assert.strictEqual(proxy.cdnHeaderFor({ ok: true, data: { at: 1, units: {} } }, 'status'), 's-maxage=60');
});
