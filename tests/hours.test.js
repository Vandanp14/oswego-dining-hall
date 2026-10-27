const test = require('node:test');
const assert = require('node:assert');
const { loadGas, fixture } = require('./load');
const { memStore } = require('./memStore');

const g = loadGas();
const plain = v => JSON.parse(JSON.stringify(v));

test('parseMealHours reads each hall card from the NetNutrition home page', () => {
  const h = plain(g.parseMealHours(fixture('home_hoursPanel.html')));
  assert.deepStrictEqual(Object.keys(h), ['Cooper Dining Center', 'Lakeside Dining Center', 'Pathfinder Dining Center']);
  assert.deepStrictEqual(h['Lakeside Dining Center'][0], { name: 'Breakfast', days: [1, 2, 3, 4, 5], open: 450, close: 600 });
  assert.deepStrictEqual(h['Cooper Dining Center'].find(m => m.name === 'Late Night'), { name: 'Late Night', days: [0, 1, 2, 3, 4], open: 1200, close: 1350 });
  // Two day ranges in one entry become two rows.
  assert.deepStrictEqual(h['Cooper Dining Center'].filter(m => m.name === 'The Creamery'), [
    { name: 'The Creamery', days: [0, 1, 2, 3, 4], open: 990, close: 1350 },
    { name: 'The Creamery', days: [5, 6], open: 990, close: 1230 },
  ]);
});

test('parseMealHours handles wrapping ranges, single days, noon and past-midnight closes', () => {
  const h = plain(g.parseMealHours('<h5 class="card-header">Test Dining Center</h5><ul>' +
    '<li>Late (Friday - Monday 10:00 pm - 1:00 am)</li><li>Brunch (Sunday 12:00 pm - 2:00 pm)</li><li>Junk</li></ul>'));
  assert.deepStrictEqual(h['Test Dining Center'], [
    { name: 'Late', days: [5, 6, 0, 1], open: 1320, close: 1500 },
    { name: 'Brunch', days: [0], open: 720, close: 840 },
  ]);
});

test('parseOpenWindows groups the hall hours table by weekday, sorted', () => {
  const w = plain(g.parseOpenWindows(fixture('hours_cooper.html')));
  assert.deepStrictEqual(w['0'], [[600, 900], [990, 1140], [1200, 1350]]);
  assert.deepStrictEqual(w['5'], [[630, 870], [990, 1140]]);
  assert.strictEqual(Object.keys(w).length, 7);
  assert.deepStrictEqual(plain(g.parseOpenWindows('')), {});
});

const fakeClient = (home, tables) => ({
  start() { return home; },
  hours(unitOid) { if (!(unitOid in tables)) throw new Error('NN:hours:http 500'); return tables[unitOid]; },
});
const liveClient = () => fakeClient(fixture('home_hoursPanel.html'),
  { 1: fixture('hours_lakeside.html'), 2: fixture('hours_cooper.html'), 3: fixture('hours_pathfinder.html') });

test('refreshHours_ stores live meal hours and open windows per unit', () => {
  const store = memStore();
  assert.strictEqual(g.refreshHours_(store, liveClient(), 1000), true);
  const h = plain(g.hoursFor_(store));
  assert.strictEqual(h.source, 'live');
  assert.strictEqual(h.fetchedAt, 1000);
  assert.deepStrictEqual(h.halls['2'].open['0'][0], [600, 900]);
  assert.strictEqual(h.halls['1'].meals[0].name, 'Breakfast');
  assert.strictEqual(h.halls['3'].meals[0].open, 420);
});

test('refreshHours_ keeps the last good copy when the page parses to nothing', () => {
  const store = memStore();
  g.refreshHours_(store, liveClient(), 1000);
  assert.strictEqual(g.refreshHours_(store, fakeClient('<html></html>', {}), 2000), false);
  assert.strictEqual(g.hoursFor_(store).fetchedAt, 1000);
});

test('refreshHours_ derives open windows from meals when a hall table fails', () => {
  const store = memStore();
  g.refreshHours_(store, fakeClient(fixture('home_hoursPanel.html'), { 1: fixture('hours_lakeside.html'), 3: fixture('hours_pathfinder.html') }), 1000);
  const cooper = plain(g.hoursFor_(store).halls['2']);
  // Friday: Lunch 10:30–2:30, Dinner 4:30–7:00, Creamery 4:30–8:30 merge into two windows.
  assert.deepStrictEqual(cooper.open['5'], [[630, 870], [990, 1230]]);
});

test('hoursFor_ falls back to the hardcoded semester hours', () => {
  const h = plain(g.hoursFor_(memStore()));
  assert.strictEqual(h.source, 'fallback');
  assert.deepStrictEqual(Object.keys(h.halls).sort(), ['1', '2', '3']);
  assert.ok(h.halls['1'].meals.some(m => m.name === 'Dinner'));
  assert.deepStrictEqual(h.halls['3'].open['1'], [[420, 900], [990, 1170]]);
});

test('mealEndsFor_ gives each meal its close time on that weekday', () => {
  const h = g.hoursFor_(memStore());
  // 2026-10-30 is a Friday: Cooper dinner ends 7:00 PM and has no Late Night.
  assert.deepStrictEqual(plain(g.mealEndsFor_(h, '2', '2026-10-30')), { Lunch: 870, Dinner: 1140, 'The Creamery': 1230 });
  assert.deepStrictEqual(plain(g.mealEndsFor_(null, '2', '2026-10-30')), {});
});

test('apiStart picks the meal from the hall real close time', () => {
  const boot = {
    serviceDate: '2026-10-29', minutes: 1150, rollover: 180, lastUnit: '2', mealEnds: g.CONFIG.mealEnds,
    halls: [{ unitOid: '2', hallName: 'Cooper' }], mealsByHall: { 2: ['Lunch', 'Dinner', 'Late Night'] }, hours: g.hoursFor_(memStore()),
  };
  // 7:10 PM Thursday: the fixed table says Dinner runs to 8:00, Cooper actually closed dinner at 7:00.
  assert.strictEqual(g.apiStartImpl_(boot, () => null).mealName, 'Late Night');
  assert.strictEqual(g.apiStartImpl_(Object.assign({}, boot, { hours: null }), () => null).mealName, 'Dinner');
});

test('bootstrap and day payload carry hours', () => {
  const store = memStore();
  const boot = g.apiBootstrapImpl_(store, { iso: '2026-10-27', minutes: 600 });
  assert.strictEqual(boot.hours.source, 'fallback');
  const day = g.dayPayloadImpl_(boot, '2026-10-27', () => null, null, 1, 600);
  assert.strictEqual(day.hours.source, 'fallback');
});

test('a failed refresh waits 30 min before the worker tries again', () => {
  const store = memStore();
  assert.strictEqual(g.hoursStale_(store, 0, g.CONFIG.hoursMaxAgeMs), true);
  assert.throws(() => g.refreshHours_(store, { start() { throw new Error('NN:start:http 500'); } }, 1000));
  assert.strictEqual(g.hoursStale_(store, 1000 + 29 * 60000, g.CONFIG.hoursMaxAgeMs), false);
  assert.strictEqual(g.hoursStale_(store, 1000 + 31 * 60000, g.CONFIG.hoursMaxAgeMs), true);
});

const closedCooper = fixture('home_unitsPanel.html').replace("openHoursInModal(2)'>Open", "openHoursInModal(2)'>Closed")
  .replace(/badge badge-success align-self-center' onclick='NetNutrition\.UI\.openHoursInModal\(2\)/, "badge badge-danger align-self-center' onclick='NetNutrition.UI.openHoursInModal(2)");

test('parseBadges reads each hall Open/Closed badge by unit', () => {
  assert.deepStrictEqual(plain(g.parseBadges(fixture('home_unitsPanel.html'))), { 1: 'open', 2: 'open', 3: 'open' });
  assert.deepStrictEqual(plain(g.parseBadges(closedCooper)), { 1: 'open', 2: 'closed', 3: 'open' });
  assert.deepStrictEqual(plain(g.parseBadges('<html></html>')), {});
});

const homeWith = units => fixture('home_hoursPanel.html') + units;
function countingClient(home) {
  const c = { starts: 0, start() { c.starts++; return home; }, hours: u => fixture({ 1: 'hours_lakeside.html', 2: 'hours_cooper.html', 3: 'hours_pathfinder.html' }[u]) };
  return c;
}

test('liveTick_ stores badges and refreshes stale hours from the same page fetch', () => {
  const store = memStore();
  const c = countingClient(homeWith(closedCooper));
  assert.deepStrictEqual(plain(g.liveTick_(store, c, 1000)), { badges: true, hours: true });
  assert.strictEqual(c.starts, 1);
  assert.deepStrictEqual(plain(g.statusPayload_(store)), { at: 1000, units: { 1: 'open', 2: 'closed', 3: 'open' } });
  assert.strictEqual(g.hoursFor_(store).source, 'live');
});

test('liveTick_ reads badges at most every 4 min and skips fresh hours', () => {
  const store = memStore();
  const c = countingClient(homeWith(fixture('home_unitsPanel.html')));
  g.liveTick_(store, c, 0);
  assert.deepStrictEqual(plain(g.liveTick_(store, c, 3 * 60000)), { badges: false, hours: false });
  assert.deepStrictEqual(plain(g.liveTick_(store, c, 5 * 60000)), { badges: true, hours: false });
  assert.strictEqual(c.starts, 2);
});

test('statusPayload_ is null before any badge read', () => {
  assert.strictEqual(g.statusPayload_(memStore()), null);
});
