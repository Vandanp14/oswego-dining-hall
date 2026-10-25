// Static checks on the page: removed per-user features stay removed, and the new copy is in place.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const page = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');

test('no Priorities tab, no redo, no write or retired calls', () => {
  for (const s of ['data-tab="prio"', 'data-redo', 'apiSavePriorities', 'apiRedoChef', 'apiSetHall', "call('start'", "call('apiMeal'", 'data-save', 'viewPrio'])
    assert.ok(!page.includes(s), s);
});

test('tab bar is Menu, Picks, Chef and the app opens on Menu', () => {
  const tabs = [...page.matchAll(/<button data-tab="(\w+)"/g)].map(m => m[1]);
  assert.deepStrictEqual(tabs, ['menu', 'picks', 'chef']);
  const labels = [...page.matchAll(/<button data-tab="\w+"[^>]*>[\s\S]*?<\/svg>([^<]+)<\/button>/g)].map(m => m[1]);
  assert.deepStrictEqual(labels, ['Menu', 'Picks', 'Chef']);
  assert.ok(/<button data-tab="menu" class="on">/.test(page));
  assert.ok(page.includes("tab: 'menu'"));
});

test('each tab has an explainer line and Chef names its four goals', () => {
  for (const s of ['Everything served today, by station.', 'Four plates the AI built from today', 'Tap one for the full plate.',
    'Max protein', 'Low carb', 'Lighter', 'Tasty', 'No plate fit a goal today']) assert.ok(page.includes(s), s);
});

test('Chef tiles open a plate sheet', () => {
  assert.ok(page.includes('data-plate=') && page.includes('function openPlateSheet(') && page.includes('function showSheet('));
});

test('Protein Picks title and goal subline', () => {
  assert.ok(page.includes("'Protein Picks'"));
  assert.ok(page.includes("'Today’s items ranked for '") && page.includes("' g protein · '"));
});

test('the page loads its menu from day files only', () => {
  assert.ok(page.includes("call('apiDay'"));
  assert.ok(page.includes('Net.saveDay(') && page.includes('Net.dayState('));
});
