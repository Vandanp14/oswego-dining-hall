const test = require('node:test');
const assert = require('node:assert');
const { loadGas, fixture } = require('./load');
const { memStore } = require('./memStore');

const g = loadGas(['Allergen.js', 'Config.js', 'Html.js', 'Parse.js', 'Label.js', 'Beef.js', 'Table.js', 'Queue.js', 'Scrape.js']);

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
});

test('pruneStore_ drops data older than the cutoff across tables', () => {
  const store = memStore({
    MenuData: [{ recordKey: 'a', menuDate: '2026-10-18' }, { recordKey: 'b', menuDate: '2026-10-19' }],
    Runs: [{ scopeKey: '2026-10-18|1|Lunch', menuDate: '2026-10-18' }, { scopeKey: '2026-10-20|1|Lunch', menuDate: '2026-10-20' }],
    ChefPicks: [{ scopeKey: 'x', menuDate: '2026-10-17' }],
    ScrapeQueue: [{ jobKey: 'j', state: 'done', menuDate: '2026-10-10' }, { jobKey: 'k', state: 'pending', menuDate: '2026-10-10' }],
    Labels: [{ itemOid: '1', fetchedAt: 0 }, { itemOid: '2', fetchedAt: 9e12 }],
  });
  g.pruneStore_(store, '2026-10-19', 1e12);
  assert.deepStrictEqual(store.tables.MenuData.map(r => r.recordKey), ['b']);
  assert.strictEqual(store.tables.Runs.length, 1);
  assert.strictEqual(store.tables.ChefPicks.length, 0);
  assert.deepStrictEqual(store.tables.ScrapeQueue.map(j => j.jobKey), ['k']);
  assert.deepStrictEqual(store.tables.Labels.map(l => l.itemOid), ['2']);
});

test('a meal with zero items completes immediately', () => {
  const store = memStore();
  syncOnce(store, fakeClient({ items: { C1: [] } }));
  const run = store.tables.Runs.find(x => x.scopeKey === '2026-10-22|2|Lunch');
  assert.strictEqual(run.complete, true);
  assert.strictEqual(run.discovered, 0);
});

test('worker skips when another worker holds the lease', () => {
  const store = memStore();
  store.setProp('WORKER_LEASE', String(9e15));
  g.enqueueSync_(store, fakeClient(), '2026-10-22', clock.now(), [{ unitOid: '2', hallName: 'Cooper Dining Hall' }], { leaseWaitMs: 0 });
  const r = g.workQueue_(store, fakeClient(), clock, 60000);
  assert.strictEqual(r.skipped, true);
});

test('worker saves each table a bounded number of times per run', () => {
  const store = memStore();
  syncOnce(store, fakeClient());
  assert.ok(store.saves.MenuData <= 3, 'MenuData saves: ' + store.saves.MenuData);
  assert.strictEqual(store.getProp('WORKER_LEASE'), '0');
});

test('label cache stores parsed values, not html', () => {
  const store = memStore();
  syncOnce(store, fakeClient());
  const l = store.tables.Labels[0];
  assert.ok(!('html' in l));
  assert.strictEqual(JSON.parse(l.labelJson).proteinG, 20);
});

test('an unchanged future meal skips label fetches', () => {
  const store = memStore();
  const client = fakeClient();
  g.enqueueSync_(store, client, '2026-10-21', clock.now(), [{ unitOid: '2', hallName: 'Cooper Dining Hall' }]);
  g.workQueue_(store, client, clock, 60000, { today: '2026-10-20' });
  const before = client.calls.label.length;
  store.save('Labels', []);
  g.enqueueSync_(store, client, '2026-10-21', clock.now(), [{ unitOid: '2', hallName: 'Cooper Dining Hall' }]);
  g.workQueue_(store, client, clock, 60000, { today: '2026-10-20' });
  assert.strictEqual(client.calls.label.length, before);
  assert.ok(store.tables.Runs.every(r => r.complete === true));
});

test("today's meal is always fully refreshed", () => {
  const store = memStore();
  const client = fakeClient();
  syncOnce(store, client);
  const before = client.calls.label.length;
  store.save('Labels', []);
  g.enqueueSync_(store, client, '2026-10-22', clock.now(), [{ unitOid: '2', hallName: 'Cooper Dining Hall' }]);
  g.workQueue_(store, client, clock, 60000, { today: '2026-10-22' });
  assert.ok(client.calls.label.length > before);
});

test('planSync stops at the last date when one is given', () => {
  const units = [{ unitOid: '2', hallName: 'Cooper Dining Hall' }];
  assert.deepStrictEqual(Array.from(g.planSync(fakeClient(), '2026-10-21', units, '2026-10-21'), j => j.menuOid), ['OLD']);
  assert.deepStrictEqual(Array.from(g.planSync(fakeClient(), '2026-10-21', units), j => j.menuOid), ['OLD', 'M1']);
});

test('enqueueSync_ queues only menus inside the window', () => {
  const store = memStore();
  g.enqueueSync_(store, fakeClient(), '2026-10-21', clock.now(), [{ unitOid: '2', hallName: 'Cooper Dining Hall' }], { toISO: '2026-10-21' });
  assert.deepStrictEqual(store.tables.ScrapeQueue.map(j => j.menuOid), ['OLD']);
});

test('pruneStore_ also drops everything after the last kept date, pending jobs included', () => {
  const store = memStore({
    MenuData: [{ recordKey: 'a', menuDate: '2026-10-23' }, { recordKey: 'b', menuDate: '2026-10-24' }, { recordKey: 'c', menuDate: '2026-10-25' }],
    Runs: [{ scopeKey: '2026-10-24|1|Lunch', menuDate: '2026-10-24' }, { scopeKey: '2026-10-30|1|Lunch', menuDate: '2026-10-30' }],
    ChefPicks: [{ scopeKey: '2026-10-31|1|Dinner', menuDate: '2026-10-31' }],
    ScrapeQueue: [{ jobKey: 'j', state: 'pending', menuDate: '2026-10-26' }, { jobKey: 'k', state: 'pending', menuDate: '2026-10-24' }],
    Labels: [],
  });
  g.pruneStore_(store, '2026-10-20', 0, '2026-10-24');
  assert.deepStrictEqual(store.tables.MenuData.map(r => r.recordKey), ['a', 'b']);
  assert.deepStrictEqual(store.tables.Runs.map(r => r.menuDate), ['2026-10-24']);
  assert.strictEqual(store.tables.ChefPicks.length, 0);
  assert.deepStrictEqual(store.tables.ScrapeQueue.map(j => j.jobKey), ['k']);
});

test('fetch counter adds up per day and resets on a new day', () => {
  const store = memStore();
  g.addFetches_(store, '2026-10-23', 100);
  g.addFetches_(store, '2026-10-23', 50);
  assert.strictEqual(g.fetchesToday_(store, '2026-10-23'), 150);
  assert.strictEqual(g.fetchesToday_(store, '2026-10-24'), 0);
  g.addFetches_(store, '2026-10-24', 7);
  assert.strictEqual(g.fetchesToday_(store, '2026-10-24'), 7);
});

test('scraping pauses once the daily fetch budget is used, leaving the rest for Chef', () => {
  const store = memStore();
  const cap = g.CONFIG.scrapeFetchBudget;
  assert.ok(cap >= 15000 && cap <= 18000);
  g.addFetches_(store, '2026-10-23', cap - 1);
  assert.strictEqual(g.scrapeAllowed_(store, '2026-10-23'), true);
  g.addFetches_(store, '2026-10-23', 1);
  assert.strictEqual(g.scrapeAllowed_(store, '2026-10-23'), false);
  assert.strictEqual(g.scrapeAllowed_(store, '2026-10-24'), true);
});

test('runMenuJob_ records each course position as courseIndex', () => {
  const client = { start() {}, selectUnit() {}, selectMenu: () => ({ kind: 'courses', courses: [{ courseOid: 'c9', courseName: 'Grill' }, { courseOid: 'c2', courseName: 'Entree' }] }),
    selectCourse: oid => [{ itemOid: oid + 'x', itemName: 'X', categoryName: null }] };
  const r = g.runMenuJob_({ menuDate: '2026-10-22', unitOid: '1', menuOid: 'M', mealName: 'Dinner', scopeKey: '2026-10-22|1|Dinner', hallName: 'L' }, client);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.occurrences.map(o => [o.courseName, o.courseIndex]))), [['Grill', 0], ['Entree', 1]]);
});

// Menu items carrying NetNutrition icons, for trait capture.
function traitClient() {
  const c = fakeClient();
  c.selectCourse = cid => (cid === 'C1' ? ['X', 'A'] : ['X', 'B']).map(id => ({ itemOid: id, itemName: 'Item ' + id, categoryName: null, servingUnit: 'ea',
    traits: id === 'A' ? ['Soy Allergen', 'Vegan'] : [] }));
  return c;
}

test('menu job stores allergen and diet traits with the traits version', () => {
  const store = memStore();
  syncOnce(store, traitClient());
  const a = store.tables.MenuData.find(r => r.itemOid === 'A');
  assert.deepStrictEqual(JSON.parse(a.traitsJson), { allergens: ['Soy'], diet: ['Vegan'] });
  assert.strictEqual(a.traitsVersion, 't1');
  assert.deepStrictEqual(JSON.parse(store.tables.MenuData.find(r => r.itemOid === 'B').traitsJson), { allergens: [], diet: [] });
  assert.ok(store.tables.Runs.every(r => r.traitsVersion === 't1'));
});

test('an unchanged future meal scraped before traits existed is rediscovered once', () => {
  const store = memStore();
  const client = traitClient();
  g.enqueueSync_(store, client, '2026-10-21', clock.now(), [{ unitOid: '2', hallName: 'Cooper Dining Hall' }]);
  g.workQueue_(store, client, clock, 60000, { today: '2026-10-20' });
  store.save('MenuData', store.load('MenuData').map(r => Object.assign({}, r, { traitsJson: '', traitsVersion: '' })));
  store.save('Runs', store.load('Runs').map(r => Object.assign({}, r, { traitsVersion: '' })));
  g.enqueueSync_(store, client, '2026-10-21', clock.now(), [{ unitOid: '2', hallName: 'Cooper Dining Hall' }]);
  g.workQueue_(store, client, clock, 60000, { today: '2026-10-20' });
  assert.deepStrictEqual(JSON.parse(store.tables.MenuData.find(r => r.itemOid === 'A').traitsJson).allergens, ['Soy']);
  assert.ok(store.tables.Runs.every(r => r.traitsVersion === 't1'));
});
