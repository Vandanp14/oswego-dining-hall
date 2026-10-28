// Runs the page's <script id="contact"> block (pure form validation) in a vm.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const SRC = (PAGE.match(/<script id="contact">([\s\S]*?)<\/script>/) || [])[1];
const window = {};
if (SRC) vm.runInContext(SRC, vm.createContext({ window }));
const C = window.Contact;
const plain = v => JSON.parse(JSON.stringify(v));

test('contact block exists', () => { assert.ok(SRC && C, 'web/index.html needs <script id="contact"> setting window.Contact'); });

test('a short message is rejected with a plain message', () => {
  assert.deepStrictEqual(plain(C.validate({ topic: 'bug', message: '  hi ', email: '' })), { ok: false, errors: { message: 'Write at least 10 characters.' } });
});

test('a message over 2,000 characters is rejected', () => {
  assert.strictEqual(C.validate({ topic: 'bug', message: 'x'.repeat(2001), email: '' }).errors.message, 'Keep it under 2,000 characters.');
});

test('a bad email is rejected and an empty one is fine', () => {
  assert.strictEqual(C.validate({ topic: 'bug', message: 'x'.repeat(20), email: 'a@' }).errors.email, 'Enter a full email address, or leave it blank.');
  assert.deepStrictEqual(plain(C.validate({ topic: 'bug', message: 'x'.repeat(20), email: '' })), { ok: true, errors: {} });
});

test('a topic is required', () => {
  assert.strictEqual(C.validate({ topic: '', message: 'x'.repeat(20), email: '' }).errors.topic, 'Pick a topic.');
});
