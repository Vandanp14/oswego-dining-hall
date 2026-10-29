// Runs the page's <script id="layout"> block (pure screen-size helpers) in a vm.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const SRC = (PAGE.match(/<script id="layout">([\s\S]*?)<\/script>/) || [])[1];
const window = {};
if (SRC) vm.runInContext(SRC, vm.createContext({ window }));
const L = window.Layout;

test('layout block exists', () => { assert.ok(SRC && L, 'web/index.html needs <script id="layout"> setting window.Layout'); });

test('mode: phone below 700, tablet to 1099, desktop from 1100', () => {
  assert.strictEqual(L.mode(320), 'phone');
  assert.strictEqual(L.mode(699), 'phone');
  assert.strictEqual(L.mode(700), 'tablet');
  assert.strictEqual(L.mode(1099), 'tablet');
  assert.strictEqual(L.mode(1100), 'desktop');
  assert.strictEqual(L.mode(2560), 'desktop');
});

test('sheets dock as a side panel only on desktop', () => {
  assert.strictEqual(L.sheetMode('desktop'), 'panel');
  assert.strictEqual(L.sheetMode('tablet'), 'modal');
  assert.strictEqual(L.sheetMode('phone'), 'modal');
});
