// Contact form mail handler (src/Contact.js): secret, validation, daily cap, plain-text mail.
const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');

const g = loadGas(['Config.js', 'Contact.js']);

function deps(extra) {
  const sent = [], cache = {};
  return Object.assign({
    sent,
    props: { get: k => ({ CONTACT_TO: 'owner@example.com', CONTACT_SECRET: 's3cret' })[k] || null },
    cache: { get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; } },
    mail: { send: m => sent.push(m) },
    todayISO: '2026-10-28',
  }, extra);
}
const req = extra => Object.assign({ action: 'contact', secret: 's3cret', topic: 'data', message: 'The chili lists no milk but has cheese.',
  context: { tab: 'menu', hall: 'Lakeside', date: '2026-10-28', meal: 'Lunch', itemOid: '42', itemName: 'Chili', version: 'v1' } }, extra);
const plain = v => JSON.parse(JSON.stringify(v));

test('a valid request sends one plain-text mail to the owner', () => {
  const d = deps();
  assert.deepStrictEqual(plain(g.handleContact_(req(), d)), { ok: true });
  assert.strictEqual(d.sent.length, 1);
  const m = d.sent[0];
  assert.strictEqual(m.to, 'owner@example.com');
  assert.strictEqual(m.subject, '[Oswego Dining] Wrong allergen or nutrition info');
  assert.ok(m.body.includes('The chili lists no milk but has cheese.'));
  assert.ok(m.body.includes('Context:') && m.body.includes('itemName: Chili'));
  assert.strictEqual(m.replyTo, undefined);
});

test('a valid reply email becomes Reply-To', () => {
  const d = deps();
  g.handleContact_(req({ email: 'student@oswego.edu' }), d);
  assert.strictEqual(d.sent[0].replyTo, 'student@oswego.edu');
});

test('wrong or missing secret is forbidden and sends nothing', () => {
  for (const secret of ['nope', undefined, '']) {
    const d = deps();
    assert.deepStrictEqual(plain(g.handleContact_(req({ secret }), d)), { ok: false, error: 'Forbidden' });
    assert.strictEqual(d.sent.length, 0);
  }
});

test('no secret configured refuses every request', () => {
  const d = deps({ props: { get: k => (k === 'CONTACT_TO' ? 'owner@example.com' : null) } });
  assert.strictEqual(g.handleContact_(req({ secret: '' }), d).ok, false);
  assert.strictEqual(d.sent.length, 0);
});

test('bad message length, topic or email is rejected', () => {
  for (const bad of [{ message: 'short' }, { message: 'x'.repeat(2001) }, { topic: 'spam' }, { email: 'a@' }, { message: 42 }]) {
    const d = deps();
    const r = g.handleContact_(req(bad), d);
    assert.strictEqual(r.ok, false, JSON.stringify(bad));
    assert.strictEqual(d.sent.length, 0);
  }
});

test('the 51st message on one day hits the cap', () => {
  const d = deps();
  for (let i = 0; i < 50; i++) assert.strictEqual(g.handleContact_(req(), d).ok, true);
  assert.deepStrictEqual(plain(g.handleContact_(req(), d)), { ok: false, error: 'Limit reached' });
  assert.strictEqual(d.sent.length, 50);
  assert.strictEqual(g.handleContact_(req(), deps({ cache: d.cache, todayISO: '2026-10-29' })).ok, true);
});

test('context values are truncated and stripped of control characters', () => {
  const d = deps();
  g.handleContact_(req({ context: { itemName: 'A\u0000B\u0007C' + 'x'.repeat(300), tab: 'menu' } }), d);
  const line = d.sent[0].body.split('\n').find(l => l.startsWith('itemName: '));
  assert.ok(!/[\u0000-\u0008]/.test(line));
  assert.ok(line.length <= 'itemName: '.length + 200, String(line.length));
  assert.ok(line.startsWith('itemName: ABC'));
});

test('the reply never echoes the recipient and nothing touches the spreadsheet', () => {
  const d = deps();
  g.openStore_ = () => { throw new Error('store must not be opened'); };
  const out = JSON.stringify(g.handleContact_(req(), d));
  assert.ok(!out.includes('owner@example.com'));
});

test('a mail failure is reported, not thrown', () => {
  const d = deps({ mail: { send: () => { throw new Error('quota'); } } });
  assert.deepStrictEqual(plain(g.handleContact_(req(), d)), { ok: false, error: 'Could not send' });
});
