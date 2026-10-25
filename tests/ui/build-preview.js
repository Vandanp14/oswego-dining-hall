// Builds tests/ui/preview.html: web/index.html with a mocked google.script.run backed by the real Api impl + fixture items.
const fs = require('fs');
const path = require('path');
const { loadGas, fixture } = require('../load');
const { memStore } = require('../memStore');

const g = loadGas();
const items = g.parseItems(fixture('itemPanel_lakeside_breakfast.html'));
let seed = 7;
const rnd = (a, b) => { seed = (seed * 9301 + 49297) % 233280; return Math.round(a + (seed / 233280) * (b - a)); };
const rows = items.map((it, i) => {
  const p = rnd(0, 32), c = rnd(0, 45), f = rnd(0, 6);
  const beef = /beef|burger/i.test(it.itemName) ? 'beef' : i % 9 === 0 ? 'unknown' : 'clear';
  return { recordKey: 'k' + i, scopeKey: '2026-10-22|1|Breakfast', menuDate: '2026-10-22', hallName: 'Lakeside Dining Hall', unitOid: '1', mealName: 'Breakfast',
    menuOid: '9527036', courseOid: '', categoryName: it.categoryName, itemOid: it.itemOid, itemName: it.itemName, servingText: '1 serving (120g)',
    caloriesKcal: rnd(40, 520), proteinG: p, totalCarbsG: c, fiberG: f, netCarbsG: Math.max(0, c - f), fatG: rnd(0, 25),
    ingredientsRaw: beef === 'unknown' ? '' : 'Ingredients for ' + it.itemName, beefStatus: beef, beefReason: beef === 'beef' ? 'mentions "beef"' : 'no beef detected in ingredients',
    nutritionStatus: 'ok', ingredientStatus: beef === 'unknown' ? 'missing' : 'ok', status: 'ok' };
});
const store = memStore({
  MenuData: rows,
  Runs: [
    { scopeKey: '2026-10-22|1|Breakfast', menuDate: '2026-10-22', unitOid: '1', hallName: 'Lakeside Dining Hall', mealName: 'Breakfast', complete: true, discovered: rows.length, updatedAt: Date.parse('2026-10-22T08:10:00Z') },
    { scopeKey: '2026-10-22|1|Lunch', menuDate: '2026-10-22', unitOid: '1', mealName: 'Lunch', complete: false, discovered: 12, updatedAt: 1 },
    { scopeKey: '2026-10-22|1|Dinner', menuDate: '2026-10-22', unitOid: '1', mealName: 'Dinner', complete: true, discovered: 0, updatedAt: 1 },
    { scopeKey: '2026-10-22|2|Lunch', menuDate: '2026-10-22', unitOid: '2', mealName: 'Lunch', complete: true, discovered: 0, updatedAt: 1 },
    { scopeKey: '2026-10-23|1|Breakfast', menuDate: '2026-10-23', unitOid: '1', mealName: 'Breakfast', complete: true, discovered: 0, updatedAt: 1 },
  ],
});
const ranked = g.rankItems(rows, g.CONFIG.goals).slice(0, 3);
// Four goal plates with totals computed from the fixture rows, as the server would.
function previewPlates() {
  const top = g.rankItems(rows, g.CONFIG.goals);
  const plate = (goal, title, picks) => {
    const items = picks.map(([i, servings]) => ({ itemOid: top[i].itemOid, itemName: top[i].itemName, servings }));
    const sum = f => items.reduce((s, x) => s + f(top.find(t => t.itemOid === x.itemOid)) * x.servings, 0);
    return { goal, title, items, totals: { caloriesKcal: sum(r => r.caloriesKcal), proteinG: sum(r => r.proteinG), netCarbsG: sum(r => r.netCarbsG), fatG: sum(r => r.fatG) } };
  };
  return [plate('protein', 'Double protein breakfast', [[0, 2], [1, 1], [2, 1]]), plate('lowcarb', 'Eggs and greens', [[1, 1], [3, 1]]),
    plate('lighter', 'Light start', [[2, 1], [4, 1]]), plate('tasty', 'Breakfast sandwich plate', [[0, 1], [5, 1], [6, 1], [3, 1]])];
}
store.save('ChefPicks', [{ scopeKey: '2026-10-22|1|Breakfast', mode: 'normal', title: 'Protein-first breakfast', status: 'ok',
  itemsJson: JSON.stringify(ranked.map((r, i) => ({ itemOid: r.itemOid, itemName: r.itemName, servings: i === 0 ? 2 : 1 }))),
  totalsJson: JSON.stringify({ caloriesKcal: 610, proteinG: 74, netCarbsG: 9, fatG: 21 }), generatedAt: 1,
  platesJson: JSON.stringify(previewPlates()) }]);
// One day file for 2026-10-22, built by the real server code, served after a short delay.
const boot = g.apiBootstrapImpl_(store, { iso: '2026-10-22', minutes: 8 * 60 });
const day = g.dayPayloadImpl_(boot, '2026-10-22', scope => {
  const [d, u, m] = scope.split('|');
  return g.mealPayload_(g.apiMealImpl_(store, d, u, m));
}, null, Date.parse('2026-10-22T12:00:00Z'), 8 * 60);
const ingredients = {};
Object.keys(day.meals).forEach(k => { const [u, m] = k.split('|'); ingredients['2026-10-22|' + k] = g.ingredientsPayload_(g.apiMealImpl_(store, '2026-10-22', u, m)); });
// The preview pins "today" to the fixture date so the saved-copy logic matches the data.
const mock = `<script>window.__R=${JSON.stringify({ day, ingredients })};Date.now=(function(t){return function(){return t}})(Date.parse('2026-10-22T12:00:00-04:00'));
window.google={script:{run:(function mk(ok,fail){var api={withSuccessHandler:function(f){return mk(f,fail)},withFailureHandler:function(f){return mk(ok,f)},
apiDay:function(d){setTimeout(function(){d===__R.day.serviceDate?ok(__R.day):ok(Object.assign({},__R.day,{serviceDate:d,meals:{},mealsByHall:{},complete:false}))},150)},
apiIngredients:function(d,u,m){setTimeout(function(){ok(__R.ingredients[[d,u,m].join('|')]||{})},100)}};return api})()}};</script>`;
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'index.html'), 'utf8').replace('<head>', '<head>' + mock);
fs.writeFileSync(path.join(__dirname, 'preview.html'), html);
console.log('wrote preview.html, meals:', Object.keys(day.meals).length, 'complete:', day.complete);
