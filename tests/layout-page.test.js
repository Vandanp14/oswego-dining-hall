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

test('polish: row press and focus follow rounded shapes', () => {
  assert.ok(/\.item::before\{[^}]*border-radius/.test(PAGE), 'rows press as an inset rounded shape');
  assert.ok(!/\.item:active\{background/.test(PAGE), 'no square press block');
  assert.ok(/\.item:focus-visible,\.more:focus-visible,\.sw:focus-visible\{outline-offset:-2px/.test(PAGE), 'focus stays inside clipped cards');
  assert.ok(PAGE.includes('.help-btn,.done,.lnk,.foot,.hrs,.mp-rm{border-radius:8px'), 'text buttons have rounded rings');
  assert.ok(/#sheetBody:focus-visible\{outline-offset:-2px/.test(PAGE), 'scroll region ring stays inside the sheet');
});

test('polish: one shadow set, one text scale, 44px targets', () => {
  const css = PAGE.slice(0, PAGE.indexOf('</style>'));
  for (const t of ['--shadow-hair', '--shadow-float', '--shadow-modal']) assert.ok(css.includes(t + ':'), t);
  const raw = (css.match(/box-shadow:[^;}]*rgba\(/g) || []).length;
  assert.ok(raw <= 3, 'raw shadows outside tokens: ' + raw);
  for (const size of ['10.5px', '11.5px', '12.5px', '13.5px']) assert.ok(!css.includes('font-size:' + size), size);
  assert.ok(/\.chip::after\{[^}]*inset:-4px 0/.test(css), 'meal chips reach 44px');
  assert.ok(/\.search\{[^}]*min-height:44px/.test(css), 'search reaches 44px');
});

test('polish: wrapped tags line up with the name', () => {
  assert.ok(/\.nm \.tag,\.mp-row \.tag\{margin:1px 6px 1px 0\}/.test(PAGE));
  assert.ok(PAGE.includes(`esc(it.itemName) + ' ' + tags`) && PAGE.includes(`esc(e.itemName) + ' ' + tags`));
});

test('review: the chip row leaves room for the 44px hit area', () => {
  assert.ok(/\.chips\{[^}]*padding:4px 0/.test(PAGE), 'overflow-x clips ::after unless the row has 4px of vertical padding');
});

test('review: keyboard focus does not land behind the floating bar', () => {
  assert.ok(/html\{scroll-padding-bottom:calc\(136px/.test(PAGE));
});
