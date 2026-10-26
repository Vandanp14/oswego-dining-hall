// Vercel Web Analytics: the loader runs only on the Vercel page, and the app sends a few named events.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { syncGasUi } = require('../scripts/sync-gas-ui');

const page = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const loader = (page.match(/<script id="analytics">([\s\S]*?)<\/script>/) || [])[1];

function runLoader(boot, hostname) {
  const added = [];
  const window = { __BOOT: boot };
  const document = { createElement: () => ({}), head: { appendChild: s => added.push(s) } };
  const navigator = {};
  vm.runInNewContext(loader, { window, document, navigator, location: { hostname }, matchMedia: () => ({ matches: false }) });
  return { window, added };
}

test('analytics loader comes before the app script', () => {
  assert.ok(loader, '<script id="analytics"> block');
  assert.ok(page.indexOf('<script id="analytics">') < page.indexOf("tab: 'menu'"));
});

test('Vercel page loads the insights script and queues events', () => {
  const { window, added } = runLoader(null, 'oswego-dining.vercel.app');
  assert.strictEqual(added.length, 1);
  assert.strictEqual(added[0].src, '/_vercel/insights/script.js');
  assert.strictEqual(typeof window.va, 'function');
  window.va('event', { name: 'Tab', data: { tab: 'chef' } });
  assert.deepStrictEqual(Array.from(window.vaq, a => a[0]), ['event', 'event']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(window.vaq[0][1])), { name: 'Open', data: { mode: 'browser' } });
});

test('Apps Script page and localhost send nothing', () => {
  for (const [boot, host] of [[{}, 'script.google.com'], [null, 'localhost'], [null, '127.0.0.1']]) {
    const { window, added } = runLoader(boot, host);
    assert.strictEqual(added.length, 0, host);
    assert.strictEqual(window.va, undefined, host);
  }
});

test('generated Apps Script page keeps the loader, which then skips itself', () => {
  assert.ok(syncGasUi(page).includes('<script id="analytics">'));
});

test('app sends Tab, Hall, Food, Plate and Return events', () => {
  assert.ok(page.includes("function track(name, data) { if (window.va) window.va('event', { name: name, data: data }); }"));
  for (const name of ['Tab', 'Hall', 'Food', 'Plate', 'Return']) assert.ok(page.includes("track('" + name + "'"), name);
});
