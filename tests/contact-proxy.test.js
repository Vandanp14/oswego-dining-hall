// The Vercel contact proxy in api/contact.js: origin, size, honeypot, timing, rate limit, upstream handling.
const test = require('node:test');
const assert = require('node:assert');

process.env.CONTACT_SECRET = 'sec';
const proxy = require('../api/contact.js');

function res() {
  const r = { headers: {}, statusCode: 200, body: '' };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = b => { r.body = b; };
  return r;
}
const NOW = 1_800_000_000_000;
let ip = 0;
function req(body, extra) {
  return Object.assign({ method: 'POST', headers: { origin: 'https://oswego-dining.vercel.app', 'x-forwarded-for': '10.0.0.' + (++ip) },
    body: JSON.stringify(Object.assign({ topic: 'bug', message: 'The hours sheet is wrong.', hp: '', fillMs: 10000, context: { tab: 'menu' } }, body)) }, extra);
}
const upOk = calls => async (url, init) => { calls.push({ url, init }); return { ok: true, text: async () => '{"ok":true}' }; };
const json = r => JSON.parse(r.body);

test('a valid message is forwarded once with the secret and returns ok', async () => {
  const calls = [], r = res();
  await proxy(req({ email: 'a@b.edu' }), r, upOk(calls), NOW);
  assert.strictEqual(r.statusCode, 200);
  assert.deepStrictEqual(json(r), { ok: true });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, proxy.EXEC_URL);
  assert.strictEqual(calls[0].init.method, 'POST');
  assert.strictEqual(calls[0].init.redirect, 'follow');
  const sent = JSON.parse(calls[0].init.body);
  assert.strictEqual(sent.action, 'contact');
  assert.strictEqual(sent.secret, 'sec');
  assert.strictEqual(sent.email, 'a@b.edu');
  assert.strictEqual(sent.hp, undefined);
  assert.strictEqual(r.headers['cache-control'], 'no-store');
});

test('rejected requests never reach Apps Script', async () => {
  const cases = [
    [Object.assign(req(), { method: 'GET' }), 405],
    [Object.assign(req(), { body: 'x'.repeat(5000) }), 413],
    [Object.assign(req(), { body: 'not json' }), 400],
    [req({}, { headers: { origin: 'https://evil.example', 'x-forwarded-for': '10.9.9.9' } }), 403],
    [req({}, { headers: { 'x-forwarded-for': '10.9.9.8' } }), 403],
  ];
  for (const [rq, code] of cases) {
    const calls = [], r = res();
    await proxy(rq, r, upOk(calls), NOW);
    assert.strictEqual(r.statusCode, code, rq.method + ' ' + String(rq.body).slice(0, 20));
    assert.strictEqual(calls.length, 0);
    assert.strictEqual(r.headers['cache-control'], 'no-store');
  }
});

test('localhost origin is allowed for the preview', async () => {
  const calls = [], r = res();
  await proxy(req({}, { headers: { origin: 'http://localhost:3000', 'x-forwarded-for': '10.7.7.7' } }), r, upOk(calls), NOW);
  assert.strictEqual(calls.length, 1);
});

test('honeypot or a too-fast submit is silently dropped', async () => {
  for (const b of [{ hp: 'spam' }, { fillMs: 1000 }, { fillMs: 'x' }, { fillMs: undefined }]) {
    const calls = [], r = res();
    await proxy(req(b), r, upOk(calls), NOW);
    assert.strictEqual(r.statusCode, 200);
    assert.deepStrictEqual(json(r), { ok: true });
    assert.strictEqual(calls.length, 0, JSON.stringify(b));
  }
});

test('the sixth message from one address within an hour is 429', async () => {
  const calls = [];
  const one = () => { const r = res(); return proxy(req({}, { headers: { origin: 'https://oswego-dining.vercel.app', 'x-forwarded-for': '10.5.5.5, 1.1.1.1' } }), r, upOk(calls), NOW).then(() => r); };
  for (let i = 0; i < 5; i++) assert.strictEqual((await one()).statusCode, 200);
  assert.strictEqual((await one()).statusCode, 429);
  assert.strictEqual(calls.length, 5);
  const later = res();
  await proxy(req({}, { headers: { origin: 'https://oswego-dining.vercel.app', 'x-forwarded-for': '10.5.5.5' } }), later, upOk(calls), NOW + 3600 * 1000 + 1);
  assert.strictEqual(later.statusCode, 200);
});

test('upstream failure or HTML is 502; a daily cap is 429', async () => {
  const cases = [
    [async () => { throw new Error('down'); }, 502],
    [async () => ({ ok: true, text: async () => '<html>Sign in</html>' }), 502],
    [async () => ({ ok: true, text: async () => '{"ok":false,"error":"Limit reached"}' }), 429],
    [async () => ({ ok: true, text: async () => '{"ok":false,"error":"Bad message"}' }), 400],
  ];
  for (const [up, code] of cases) {
    const r = res();
    await proxy(req(), r, up, NOW);
    assert.strictEqual(r.statusCode, code);
    assert.strictEqual(json(r).ok, false);
  }
});

test('no secret configured is 503 and never fetched', async () => {
  const saved = process.env.CONTACT_SECRET; delete process.env.CONTACT_SECRET;
  const calls = [], r = res();
  await proxy(req(), r, upOk(calls), NOW);
  process.env.CONTACT_SECRET = saved;
  assert.strictEqual(r.statusCode, 503);
  assert.strictEqual(calls.length, 0);
});

test('a phone clock far from the server clock does not matter', async () => {
  const calls = [], r = res();
  await proxy(req({ fillMs: 8000, openedAt: NOW + 3600 * 1000 }), r, upOk(calls), NOW);
  assert.strictEqual(calls.length, 1);
});
