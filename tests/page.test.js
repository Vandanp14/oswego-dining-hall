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

test('tab bar is Picks, Chef, Menu', () => {
  const tabs = [...page.matchAll(/<button data-tab="(\w+)"/g)].map(m => m[1]);
  assert.deepStrictEqual(tabs, ['picks', 'chef', 'menu']);
  const labels = [...page.matchAll(/<button data-tab="\w+"[^>]*>[\s\S]*?<\/svg>([^<]+)<\/button>/g)].map(m => m[1]);
  assert.deepStrictEqual(labels, ['Picks', 'Chef', 'Menu']);
});

test('Protein Picks title and goal subline', () => {
  assert.ok(page.includes("'Protein Picks'"));
  assert.ok(page.includes("'Ranked for '") && page.includes("' g protein · '"));
});

test('the page loads its menu from day files only', () => {
  assert.ok(page.includes("call('apiDay'"));
  assert.ok(page.includes('Net.saveDay(') && page.includes('Net.dayState('));
});
