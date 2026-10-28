const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');
const { memStore } = require('./memStore');

const g = loadGas(['Allergen.js', 'Config.js', 'Html.js', 'Hours.js', 'Table.js', 'Rank.js', 'ServiceDay.js', 'ChefLogic.js', 'Gemini.js', 'Chef.js', 'Api.js']);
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
  const text = JSON.stringify({ plates: [{ goal: 'protein', dish: 'plate', title: 'Protein plate',
    items: ids.map((i, n) => ({ itemOid: i, servings: 1, role: n ? 'side' : 'main' })), steps: [{ station: 'Entree', text: 'Grab it' }] }] });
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
  assert.deepStrictEqual(JSON.parse(rec.platesJson).map(p => p.goal), ['protein']);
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

test('bootstrap lists meals per hall for the service date', () => {
  const b = g.apiBootstrapImpl_(seeded(), { iso: '2026-10-23', minutes: 60 });
  assert.strictEqual(b.serviceDate, '2026-10-22');
  assert.deepStrictEqual(Array.from(b.mealsByHall['1']), ['Dinner']);
});

test('a failed chef call keeps the previous good plate and backs off', () => {
  const store = seeded();
  g.generateChef_(store, SCOPE, { httpFn: geminiOk(['B', 'C']), apiKey: 'K', nowMs: 5 });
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

// No daily targets anywhere in what the page receives; Chef plate goals are the only "goal" keys.
function goalKeys_(v, path, out) {
  if (Array.isArray(v)) v.forEach((x, i) => goalKeys_(x, path + '[' + i + ']', out));
  else if (v && typeof v === 'object') Object.keys(v).forEach(k => {
    if (/goal/i.test(k) && !/plates\[\d+\]$/.test(path)) out.push(path + '.' + k);
    goalKeys_(v[k], path + '.' + k, out);
  });
  return out;
}

test('bootstrap and meal payloads carry no goals', () => {
  const s = seeded();
  const b = JSON.parse(JSON.stringify(g.apiBootstrapImpl_(s, { iso: '2026-10-22', minutes: 600 })));
  assert.deepStrictEqual(goalKeys_(b, 'boot', []), []);
  const m = JSON.parse(JSON.stringify(g.apiMealImpl_(s, '2026-10-22', '1', 'Dinner')));
  assert.deepStrictEqual(goalKeys_(m, 'meal', []), []);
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
  const http = req => (++n === 1 ? { code: 503, headers: {}, body: '{}' } : geminiOk(['B', 'C'])(req));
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

test('sync covers today and tomorrow only', () => {
  assert.strictEqual(g.CONFIG.syncDays, 2);
});

test('chefDue_ ignores a stale GOALS_VERSION property', () => {
  const s = seeded();
  s.save('ChefPicks', [{ scopeKey: SCOPE, forUpdatedAt: 1, goalsVersion: g.goalsVersion_(s), nextTryAt: 0 }]);
  s.setProp('GOALS_VERSION', '7');
  assert.strictEqual(g.chefDue_(s, 10).length, 0);
});

test('generateChef marks nomatch after every model returns no usable dish', () => {
  const store = seeded(); const calls = [];
  const rec = g.generateChef_(store, SCOPE, { httpFn: geminiOk(['A'], calls), apiKey: 'K', nowMs: 5 });
  assert.strictEqual(rec.status, 'nomatch');
  assert.strictEqual(calls.length, 3);
  // Pages still on the previous shell draw the legacy title, so it must read sensibly.
  assert.strictEqual(store.tables.ChefPicks[0].title, 'No plate fit a goal today');
  assert.strictEqual(store.tables.ChefPicks[0].nextTryAt, 0);
  assert.strictEqual(g.chefDue_(store, 10 * 3600 * 1000).length, 0);
  store.save('Runs', store.load('Runs').map(r => Object.assign(r, { updatedAt: 2 })));
  assert.strictEqual(g.chefDue_(store, 20).length, 1);
});

test('generateChef treats broken JSON from every model as an error with backoff, not nomatch', () => {
  const store = seeded();
  const http = () => ({ code: 200, headers: {}, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"plates": [{"goal": "prot' }] } }] }) });
  const rec = g.generateChef_(store, SCOPE, { httpFn: http, apiKey: 'K', nowMs: 5 });
  assert.strictEqual(rec.status, 'error');
  assert.ok(store.tables.ChefPicks[0].nextTryAt > 5);
});

test('generateChef treats an outage mixed with bad replies as an error with backoff', () => {
  const store = seeded(); let n = 0;
  const http = req => (++n === 1 ? { code: 503, headers: {}, body: '' } : geminiOk(['A'])(req));
  const rec = g.generateChef_(store, SCOPE, { httpFn: http, apiKey: 'K', nowMs: 5 });
  assert.strictEqual(rec.status, 'error');
  assert.ok(store.tables.ChefPicks[0].nextTryAt > 5);
});

test('generateChef stores dish, roles and steps', () => {
  const store = seeded();
  const rec = g.generateChef_(store, SCOPE, { httpFn: geminiOk(['B', 'C']), apiKey: 'K', nowMs: 5 });
  const p = JSON.parse(rec.platesJson)[0];
  assert.strictEqual(p.dish, 'plate');
  assert.deepStrictEqual(p.items.map(i => i.role), ['main', 'side']);
  assert.deepStrictEqual(p.steps, [{ station: 'Entree', text: 'Grab it' }]);
});

test('apiMeal exposes chef.plates and [] for legacy rows', () => {
  const store = seeded();
  g.generateChef_(store, SCOPE, { httpFn: geminiOk(['B', 'C']), apiKey: 'K', nowMs: 5 });
  assert.strictEqual(g.apiMealImpl_(store, '2026-10-22', '1', 'Dinner').chef.plates[0].goal, 'protein');
  store.save('ChefPicks', store.load('ChefPicks').map(r => Object.assign(r, { platesJson: '' })));
  assert.deepStrictEqual([...g.apiMealImpl_(store, '2026-10-22', '1', 'Dinner').chef.plates], []);
});

test('the dishes goals version makes existing plates due once', () => {
  const s = seeded();
  assert.strictEqual(g.goalsVersion_(s), 'standard-1');
  s.save('ChefPicks', [{ scopeKey: SCOPE, forUpdatedAt: 1, goalsVersion: 'defaults', nextTryAt: 0 }]);
  assert.strictEqual(g.chefDue_(s, 10).length, 1);
});

test('bootstrap lists the allergen switches without keywords', () => {
  const b = JSON.parse(JSON.stringify(g.apiBootstrapImpl_(seeded(), { iso: '2026-10-22', minutes: 600 })));
  assert.strictEqual(b.allergenSwitches.length, 10);
  assert.deepStrictEqual(b.allergenSwitches[0], { id: 'milk', label: 'Milk', nn: ['Milk', 'Dairy'] });
  assert.strictEqual(b.allergenSwitches[4].note, 'Includes coconut');
  assert.ok(b.allergenSwitches.every(s => s.kw === undefined));
});

test('POST action contact goes to the contact handler; reads still route as before', () => {
  const seen = [];
  const contact = r => { seen.push(r.action); return { ok: true }; };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.handlePost_('{"action":"contact","message":"x"}', undefined, contact))), { ok: true });
  assert.deepStrictEqual(seen, ['contact']);
  assert.strictEqual(g.handlePost_('{"action":"nope"}', undefined, contact).error, 'Unknown action');
  assert.strictEqual(g.handlePost_('not json', undefined, contact).error, 'Bad request');
});

test('appsscript.json asks for the send_mail scope', () => {
  const m = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'appsscript.json'), 'utf8'));
  assert.ok(m.oauthScopes.includes('https://www.googleapis.com/auth/script.send_mail'));
});
