// src/Index.html is generated from web/index.html; the old Apps Script link must serve the same UI.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { syncGasUi } = require('../scripts/sync-gas-ui');

const ROOT = path.join(__dirname, '..');
const web = fs.readFileSync(path.join(ROOT, 'web', 'index.html'), 'utf8');

test('src/Index.html equals sync output of web/index.html', () => {
  assert.strictEqual(fs.readFileSync(path.join(ROOT, 'src', 'Index.html'), 'utf8'), syncGasUi(web), 'run npm run sync:gas');
});

test('web/index.html contains no Apps Script template tags', () => {
  assert.ok(!web.includes('<?'));
});

test('sync injects the boot template and keeps doctype first', () => {
  const out = syncGasUi(web);
  assert.ok(out.includes('<script>window.__BOOT = <?!= bootJson ?>;</script>'));
  assert.ok(!out.includes('window.__BOOT = null;'));
  assert.ok(/^<!doctype html>/i.test(out));
  assert.ok(out.includes('GENERATED from web/index.html'));
});

test('sync strips links that only exist on Vercel', () => {
  const out = syncGasUi('<!doctype html>\n<link rel="manifest" href="/m">\n<link rel="apple-touch-icon" href="/i.png">\n<link rel="icon" type="image/png" href="/i.png">\n<script>window.__BOOT = null;</script>\n');
  assert.ok(!out.includes('rel="icon"'));
  assert.ok(!out.includes('rel="manifest"'));
  assert.ok(!out.includes('apple-touch-icon'));
});

test('sync refuses a page without the boot marker', () => {
  assert.throws(() => syncGasUi('<!doctype html><p>no marker</p>'), /boot marker/);
});
