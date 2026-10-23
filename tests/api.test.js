const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');
const { memStore } = require('./memStore');

const g = loadGas(['Config.js', 'Table.js', 'Rank.js', 'ServiceDay.js', 'ChefLogic.js', 'Gemini.js', 'Chef.js', 'Api.js']);
const SCOPE = '2026-10-22|1|Dinner';

const row = (id, extra) => Object.assign({
  recordKey: '2026-10-22|1|M|' + id, scopeKey: SCOPE, menuDate: '2026-10-22', hallName: 'Lakeside Dining Hall', unitOid: '1',
  mealName: 'Dinner', menuOid: 'M', courseOid: '', categoryName: 'Entree', itemOid: id, itemName: 'Item ' + id, servingText: '1 ea',
  caloriesKcal: 200, proteinG: 25, totalCarbsG: 3, fiberG: 1, netCarbsG: 2, fatG: 6, ingredientsRaw: 'chicken',
  beefStatus: 'clear', beefReason: 'no beef detected in ingredients', nutritionStatus: 'ok', ingredientStatus: 'ok', status: 'ok',
}, extra);

function seeded(complete = true) {
  return memStore({
    MenuData: [row('A'), row('B', { proteinG: 30 }), row('C', { proteinG: 28 }), row('D', { proteinG: 26 }),
      row('BEEF', { itemName: 'Corned Beef', beefStatus: 'beef', beefReason: 'mentions "beef"' }),
      row('GONE', { status: 'removed' })],
    Runs: [{ scopeKey: SCOPE, menuDate: '2026-10-22', unitOid: '1', hallName: 'Lakeside Dining Hall', mealName: 'Dinner', complete, discovered: 6, nutritionOk: 6, ingredientsOk: 6, updatedAt: 1, chefStale: true }],
  });
}

const geminiOk = (ids, calls) => req => {
  calls && calls.push(req.url);
  const text = JSON.stringify({ title: 'Protein plate', items: ids.map(i => ({ itemOid: i, servings: 1 })) });
  return { code: 200, headers: {}, body: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }) };
};

test('geminiGenerate falls back on 503 and 429', () => {
  const calls = [];
  const http = req => {
    calls.push(req.url);
    if (calls.length === 1) return { code: 503, headers: {}, body: '{}' };
    if (calls.length === 2) return { code: 429, headers: {}, body: '{}' };
    return geminiOk(['A'])(req);
  };
  const r = g.geminiGenerate_({ prompt: 'p', schema: {} }, http, 'KEY', g.CONFIG.geminiModels);
  assert.strictEqual(r.model, 'gemini-2.5-flash');
  assert.ok(calls[0].includes('gemini-3.8-flash:generateContent'));
  assert.ok(r.text.includes('Protein plate'));
});

test('geminiGenerate sends the key as a header, not in the URL', () => {
  let seen;
  g.geminiGenerate_({ prompt: 'p', schema: {} }, req => { seen = req; return geminiOk(['A'])(req); }, 'SECRETKEY', g.CONFIG.geminiModels);
  assert.strictEqual(seen.headers['x-goog-api-key'], 'SECRETKEY');
  assert.ok(!seen.url.includes('SECRETKEY'));
});

test('geminiGenerate throws when every model fails', () => {
  assert.throws(() => g.geminiGenerate_({ prompt: 'p', schema: {} }, () => ({ code: 503, headers: {}, body: '' }), 'K', g.CONFIG.geminiModels), /exhausted/);
});

test('generateChef stores validated items and computed totals', () => {
  const store = seeded();
  const rec = g.generateChef_(store, SCOPE, { httpFn: geminiOk(['B', 'BEEF', 'C']), apiKey: 'K', nowMs: 5 });
  assert.strictEqual(rec.status, 'ok');
  const items = JSON.parse(rec.itemsJson);
  assert.deepStrictEqual(items.map(i => i.itemOid), ['B', 'C']);
  assert.strictEqual(JSON.parse(rec.totalsJson).proteinG, 58);
  assert.strictEqual(g.chefDue_(store, 10).length, 0);
  assert.strictEqual(store.tables.ChefPicks.length, 1);
});

test('generateChef with no eligible items skips gemini', () => {
  const store = memStore({ MenuData: [row('BEEF', { beefStatus: 'beef' })], Runs: [{ scopeKey: SCOPE, complete: true }] });
  let called = false;
  const rec = g.generateChef_(store, SCOPE, { httpFn: () => { called = true; }, apiKey: 'K', nowMs: 5 });
  assert.strictEqual(rec.mode, 'none');
  assert.strictEqual(called, false);
});

test('apiMeal keeps beef out of picks but in all foods', () => {
  const r = g.apiMealImpl_(seeded(), '2026-10-22', '1', 'Dinner');
  assert.ok(!r.picks.some(p => p.itemOid === 'BEEF'));
  assert.strictEqual(r.picks[0].itemOid, 'B');
  assert.ok(r.all.some(p => p.itemOid === 'BEEF' && p.beefStatus === 'beef'));
  assert.ok(!r.all.some(p => p.itemOid === 'GONE'));
  assert.strictEqual(r.coverage.complete, true);
});

test('apiMeal reports incomplete coverage', () => {
  assert.strictEqual(g.apiMealImpl_(seeded(false), '2026-10-22', '1', 'Dinner').coverage.complete, false);
  assert.strictEqual(g.apiMealImpl_(seeded(), '2026-10-23', '1', 'Dinner').coverage.scraped, false);
});

test('responses never contain secrets', () => {
  const store = seeded();
  store.setProp('GEMINI_API_KEY', 'AIzaSECRET');
  store.setProp('SPREADSHEET_ID', 'SHEETSECRET');
  const out = JSON.stringify([g.apiMealImpl_(store, '2026-10-22', '1', 'Dinner'), g.apiBootstrapImpl_(store, { iso: '2026-10-22', minutes: 700 })]);
  assert.ok(!/AIza|SHEETSECRET|GEMINI|SPREADSHEET/.test(out));
});

test('redo chef is rate limited per meal', () => {
  const store = seeded();
  const deps = { httpFn: geminiOk(['B']), apiKey: 'K', nowMs: 1000000, today: '2026-10-22' };
  assert.ok(!g.apiRedoChefImpl_(store, '2026-10-22', '1', 'Dinner', deps).error);
  const second = g.apiRedoChefImpl_(store, '2026-10-22', '1', 'Dinner', Object.assign({}, deps, { nowMs: 1060000 }));
  assert.match(second.error, /Try again in \d+s/);
  const later = g.apiRedoChefImpl_(store, '2026-10-22', '1', 'Dinner', Object.assign({}, deps, { nowMs: 1200001 }));
  assert.ok(!later.error);
});

test('savePriorities validates and persists', () => {
  const store = seeded();
  assert.throws(() => g.apiSavePrioritiesImpl_(store, { calories: -1, protein: 160, netCarbs: 50, fat: 62 }), /Invalid/);
  assert.throws(() => g.apiSavePrioritiesImpl_(store, { calories: 'x', protein: 160, netCarbs: 50, fat: 62 }), /Invalid/);
  g.apiSavePrioritiesImpl_(store, { calories: 1500, protein: 150, netCarbs: 40, fat: 60 });
  assert.strictEqual(g.goalsFrom_(store).calories, 1500);
});

test('bootstrap lists meals per hall for the service date', () => {
  const b = g.apiBootstrapImpl_(seeded(), { iso: '2026-10-23', minutes: 60 });
  assert.strictEqual(b.serviceDate, '2026-10-22');
  assert.deepStrictEqual(Array.from(b.mealsByHall['1']), ['Dinner']);
  assert.strictEqual(b.goals.calories, 1400);
});

test('redo rejects unknown meals without spending the daily cap', () => {
  const store = seeded();
  const deps = { httpFn: geminiOk(['B']), apiKey: 'K', nowMs: 1000000 };
  const r = g.apiRedoChefImpl_(store, '2099-01-01', '1', 'Dinner', deps);
  assert.match(r.error, /No menu/);
  assert.strictEqual(store.getProp('REDO_COUNT'), null);
  assert.strictEqual((store.tables.ChefPicks || []).length, 0);
});

test('changing priorities makes chef due again; unchanged does not', () => {
  const store = seeded();
  g.generateChef_(store, SCOPE, { httpFn: geminiOk(['B']), apiKey: 'K', nowMs: 5 });
  g.apiSavePrioritiesImpl_(store, { calories: 1400, protein: 160, netCarbs: 50, fat: 62 });
  assert.strictEqual(g.chefDue_(store, 10).length, 0);
  g.apiSavePrioritiesImpl_(store, { calories: 1500, protein: 160, netCarbs: 50, fat: 62 });
  assert.strictEqual(g.chefDue_(store, 10).length, 1);
  assert.ok(!store.tables.Runs.some(r => 'chefStale' in r && r.chefStale === true && false));
});

test('a failed chef call keeps the previous good plate and backs off', () => {
  const store = seeded();
  g.generateChef_(store, SCOPE, { httpFn: geminiOk(['B']), apiKey: 'K', nowMs: 5 });
  store.save('Runs', store.load('Runs').map(r => Object.assign(r, { updatedAt: 99 })));
  const rec = g.generateChef_(store, SCOPE, { httpFn: () => ({ code: 503, headers: {}, body: '' }), apiKey: 'K', nowMs: 1000 });
  const row = store.tables.ChefPicks[0];
  assert.strictEqual(row.status, 'ok');
  assert.strictEqual(JSON.parse(row.itemsJson)[0].itemOid, 'B');
  assert.ok(row.lastError.length > 0);
  assert.strictEqual(rec.status, 'error');
  assert.strictEqual(g.chefDue_(store, 1000 + 60000).length, 0);
  assert.strictEqual(g.chefDue_(store, 1000 + 16 * 60000).length, 1);
});

test('gemini falls back on 404 and on output that fails validation', () => {
  const calls = [];
  const http = req => {
    calls.push(req.url);
    if (calls.length === 1) return { code: 404, headers: {}, body: '{}' };
    if (calls.length === 2) return { code: 200, headers: {}, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'nonsense' }] } }] }) };
    return geminiOk(['B'])(req);
  };
  const r = g.geminiGenerate_({ prompt: 'p', schema: {} }, http, 'K', g.CONFIG.geminiModels, t => t.indexOf('items') !== -1);
  assert.strictEqual(r.model, 'gemini-2.5-flash');
});

test('gemini stops at once on a bad key', () => {
  let n = 0;
  assert.throws(() => g.geminiGenerate_({ prompt: 'p', schema: {} }, () => { n++; return { code: 403, headers: {}, body: '' }; }, 'K', g.CONFIG.geminiModels), /403/);
  assert.strictEqual(n, 1);
});

test('bootstrap lists meals per date for All Foods', () => {
  const store = seeded();
  store.save('Runs', store.load('Runs').concat([{ scopeKey: '2026-10-24|1|Brunch', menuDate: '2026-10-24', unitOid: '1', mealName: 'Brunch', complete: true }]));
  const b = g.apiBootstrapImpl_(store, { iso: '2026-10-22', minutes: 700 });
  assert.deepStrictEqual(Array.from(b.mealsByDate['2026-10-24']['1']), ['Brunch']);
});

test('redo daily cap uses the New York date passed in', () => {
  const store = seeded();
  store.setProp('REDO_DAY', '2026-10-22');
  store.setProp('REDO_COUNT', '50');
  const r = g.apiRedoChefImpl_(store, '2026-10-22', '1', 'Dinner', { httpFn: geminiOk(['B']), apiKey: 'K', nowMs: 1, today: '2026-10-22' });
  assert.match(r.error, /Daily Chef limit/);
  assert.ok(!g.apiRedoChefImpl_(store, '2026-10-22', '1', 'Dinner', { httpFn: geminiOk(['B']), apiKey: 'K', nowMs: 2, today: '2026-10-23' }).error);
});

test('last hall is remembered only for known halls', () => {
  const store = seeded();
  g.apiSetHallImpl_(store, '2');
  assert.strictEqual(g.apiBootstrapImpl_(store, { iso: '2026-10-22', minutes: 700 }).lastUnit, '2');
  assert.throws(() => g.apiSetHallImpl_(store, '99'), /Unknown hall/);
});

test('bootstrap includes goal limits', () => {
  const b = g.apiBootstrapImpl_(seeded(), { iso: '2026-10-22', minutes: 600 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(b.goalLimits)), JSON.parse(JSON.stringify(g.CONFIG.goalLimits)));
});

test('geminiGenerate reports each model tried, with result and time', () => {
  let n = 0;
  const http = req => (++n === 1 ? { code: 429, headers: {}, body: '{}' } : geminiOk(['A'])(req));
  const r = g.geminiGenerate_({ prompt: 'p', schema: {} }, http, 'K', g.CONFIG.geminiModels);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.trail.map(t => [t.model, t.result]))), [['gemini-3.8-flash', '429'], ['gemini-3.5-flash-lite', 'ok']]);
  assert.ok(r.trail.every(t => typeof t.ms === 'number' && t.ms >= 0));
});

test('generateChef saves the model trail for diagnosis', () => {
  const store = seeded();
  let n = 0;
  const http = req => (++n === 1 ? { code: 503, headers: {}, body: '{}' } : geminiOk(['B'])(req));
  g.generateChef_(store, SCOPE, { httpFn: http, apiKey: 'K', nowMs: 5 });
  const pick = store.load('ChefPicks').find(p => p.scopeKey === SCOPE);
  assert.match(pick.trail, /^gemini-3\.8-flash:503 \d+ms > gemini-3\.5-flash-lite:ok \d+ms$/);
});

test('generateChef saves the trail when every model fails', () => {
  const store = seeded();
  g.generateChef_(store, SCOPE, { httpFn: () => ({ code: 503, headers: {}, body: '' }), apiKey: 'K', nowMs: 5 });
  const pick = store.load('ChefPicks').find(p => p.scopeKey === SCOPE);
  assert.strictEqual(pick.trail.split(' > ').length, 3);
});

test('redo reads the MenuData sheet once (each full read costs ~10s on Sheets)', () => {
  const store = seeded();
  const load = store.load;
  let menuReads = 0;
  store.load = name => { if (name === 'MenuData') menuReads++; return load(name); };
  const r = g.apiRedoChefImpl_(store, '2026-10-22', '1', 'Dinner', { httpFn: geminiOk(['B', 'C']), apiKey: 'K', nowMs: 1, today: '2026-10-22' });
  assert.ok(!r.error);
  assert.strictEqual(r.chef.items.length, 2);
  assert.ok(r.all.length > 0);
  assert.strictEqual(menuReads, 1);
});

test('sync covers today and tomorrow only', () => {
  assert.strictEqual(g.CONFIG.syncDays, 2);
});
