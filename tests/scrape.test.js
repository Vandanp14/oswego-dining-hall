const test = require('node:test');
const assert = require('node:assert');
const { loadGas, fixture } = require('./load');
const { memStore } = require('./memStore');

const g = loadGas(['Config.js', 'Html.js', 'Parse.js', 'Label.js', 'Beef.js', 'Table.js', 'Queue.js', 'Scrape.js']);

const labelHtml = (name, protein) =>
  `<div id='nutritionLabel'><td class='cbo_nn_LabelHeader'>${name}</td> Serving Size: 1 ea Calories 200 Total Fat 5g Total Carbohydrate 3g Dietary Fiber 1g Protein ${protein}g Ingredients: chicken, salt</div>`;

// Fake client: Cooper menu M1 with two courses; item 'X' appears in both courses.
function fakeClient(opts) {
  const o = Object.assign({ items: { C1: ['X', 'A'], C2: ['X', 'B'] }, failFirstLabel: false }, opts);
  const calls = { label: [], start: 0 };
  let failed = false;
  return {
    calls,
    start() { calls.start++; },
    selectUnit(u) {
      return { hallName: 'Cooper Dining Hall', menus: [
        { menuDate: '2026-10-21', mealName: 'Dinner', menuOid: 'OLD' },
        { menuDate: '2026-10-22', mealName: 'Lunch', menuOid: 'M1' },
      ] };
    },
    selectMenu() { return { kind: 'courses', courses: Object.keys(o.items).map(c => ({ courseOid: c, courseName: 'Course ' + c })) }; },
    selectCourse(c) { return (o.items[c] || []).map(id => ({ itemOid: id, itemName: 'Item ' + id, categoryName: null, servingUnit: 'ea' })); },
    label(id) {
      calls.label.push(id);
      if (o.failFirstLabel && !failed) { failed = true; throw new Error('NN:label:empty body for ' + id); }
      return labelHtml('Item ' + id, 20);
    },
  };
}

const clock = (() => { let t = 1e12; return { now: () => (t += 1000) }; })();

function syncOnce(store, client) {
  g.enqueueSync_(store, client, '2026-10-22', clock.now(), [{ unitOid: '2', hallName: 'Cooper Dining Hall' }]);
  return g.workQueue_(store, client, clock, 60000);
}

test('planSync keeps menus from the given date on', () => {
  const jobs = g.planSync(fakeClient(), '2026-10-22', [{ unitOid: '2', hallName: 'Cooper Dining Hall' }]);
  assert.deepStrictEqual(Array.from(jobs, j => j.menuOid), ['M1']);
  assert.strictEqual(jobs[0].kind, 'menu');
});

test('cooper menu job yields one occurrence per course item, one label per item id', () => {
  const store = memStore();
  const client = fakeClient();
  const r = syncOnce(store, client);
  const rows = store.tables.MenuData;
  assert.strictEqual(rows.length, 4);
  assert.deepStrictEqual(client.calls.label.slice().sort(), ['A', 'B', 'X']);
  assert.ok(rows.every(x => x.status === 'ok' && x.proteinG === 20 && x.beefStatus === 'clear'));
  assert.ok(rows.find(x => x.courseOid === 'C2' && x.itemOid === 'X').categoryName === 'Course C2');
  assert.deepStrictEqual(Array.from(r.mealsCompleted), ['2026-10-22|2|Lunch']);
});

test('label failure restarts the session and retries once', () => {
  const store = memStore();
  const client = fakeClient({ failFirstLabel: true });
  syncOnce(store, client);
  assert.ok(store.tables.MenuData.every(x => x.status === 'ok'));
  assert.ok(client.calls.start >= 2);
});

test('running sync twice creates no duplicate records', () => {
  const store = memStore();
  syncOnce(store, fakeClient());
  syncOnce(store, fakeClient());
  const keys = store.tables.MenuData.map(x => x.recordKey);
  assert.strictEqual(new Set(keys).size, keys.length);
  assert.strictEqual(keys.length, 4);
});

test('complete re-scrape marks vanished items removed', () => {
  const store = memStore();
  syncOnce(store, fakeClient());
  syncOnce(store, fakeClient({ items: { C1: ['X', 'A'], C2: ['X'] } }));
  const b = store.tables.MenuData.find(x => x.itemOid === 'B');
  assert.strictEqual(b.status, 'removed');
  assert.strictEqual(store.tables.MenuData.filter(x => x.status === 'ok').length, 3);
});

test('an unfinished scope never marks anything removed', () => {
  const store = memStore();
  syncOnce(store, fakeClient());
  const client = fakeClient({ items: { C1: ['X'] } });
  g.enqueueSync_(store, client, '2026-10-22', clock.now(), [{ unitOid: '2', hallName: 'Cooper Dining Hall' }]);
  // Budget too small for any item job: only the menu job runs.
  g.workQueue_(store, client, clock, 1, { maxIterations: 1 });
  assert.ok(store.tables.MenuData.every(x => x.status !== 'removed'));
  const run = store.tables.Runs.find(x => x.scopeKey === '2026-10-22|2|Lunch');
  assert.strictEqual(run.complete, false);
});

test('runs row records coverage counts', () => {
  const store = memStore();
  syncOnce(store, fakeClient());
  const run = store.tables.Runs.find(x => x.scopeKey === '2026-10-22|2|Lunch');
  assert.strictEqual(run.complete, true);
  assert.strictEqual(run.discovered, 4);
  assert.strictEqual(run.nutritionOk, 4);
  assert.strictEqual(run.chefStale, true);
});
