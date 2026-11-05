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
    nutritionStatus: 'ok', ingredientStatus: beef === 'unknown' ? 'missing' : 'ok', status: 'ok',
    traitsJson: i % 11 === 5 ? '' : JSON.stringify(g.splitTraits(it.traits)) };
});
// My Plate fixtures: known numbers, missing and zero values, one id at two stations, hostile text, an allergen, and a second meal.
const milkTraits = JSON.stringify(g.splitTraits(['Milk']));
const plateRow = (key, name, station, itemOid, n, over) => Object.assign({ recordKey: key, scopeKey: '2026-10-22|1|Breakfast', menuDate: '2026-10-22', hallName: 'Lakeside Dining Hall', unitOid: '1', mealName: 'Breakfast',
  menuOid: '9527036', courseOid: '', categoryName: station, itemOid, itemName: name, servingText: '1 serving (120g)', caloriesKcal: n[0], proteinG: n[1], totalCarbsG: n[2], fiberG: n[3], netCarbsG: n[2] == null || n[3] == null ? null : Math.max(0, n[2] - n[3]), fatG: n[4],
  ingredientsRaw: 'Ingredients for ' + name, beefStatus: 'clear', beefReason: 'no beef detected in ingredients', nutritionStatus: 'ok', ingredientStatus: 'ok', status: 'ok', traitsJson: JSON.stringify(g.splitTraits([])) }, over);
const plateRows = [
  plateRow('p1', 'Plate Test Chicken', 'Grill', '900001', [200, 30, 4, 1, 8]),
  plateRow('p2', 'Plate Test Chicken', 'Deli', '900001', [999, 99, 9, 9, 9]),
  plateRow('p3', 'Plate Test Rice', 'Sides', '900002', [100, 2, 22, 2, 0]),
  plateRow('p4', 'Plate Test NoData', 'Sides', '-900003', [null, null, null, null, null], { nutritionStatus: 'missing' }),
  plateRow('p5', 'Plate Test Zero', 'Sides', '900004', [0, 0, 0, 0, 0]),
  plateRow('p6', 'Plate Test Milk', 'Sides', '900005', [150, 8, 12, 0, 8], { traitsJson: milkTraits }),
  plateRow('p7', 'Hostile <img src=x onerror=window.__pwn=1> "Name" & Co', 'Sides', '900006', [50, 1, 1, 0, 1]),
  plateRow('p8', 'Plate Cross Soup', 'Soup', '900007', [120, 9, 14, 3, 2], { recordKey: 'p8', scopeKey: '2026-10-22|2|Lunch', unitOid: '2', mealName: 'Lunch', hallName: 'Cooper Dining Hall' }),
];
const store = memStore({
  MenuData: rows.concat(plateRows),
  Runs: [
    { scopeKey: '2026-10-22|1|Breakfast', menuDate: '2026-10-22', unitOid: '1', hallName: 'Lakeside Dining Hall', mealName: 'Breakfast', complete: true, discovered: rows.length, updatedAt: Date.parse('2026-10-22T08:10:00Z') },
    { scopeKey: '2026-10-22|1|Lunch', menuDate: '2026-10-22', unitOid: '1', mealName: 'Lunch', complete: false, discovered: 12, updatedAt: 1 },
    { scopeKey: '2026-10-22|1|Dinner', menuDate: '2026-10-22', unitOid: '1', mealName: 'Dinner', complete: true, discovered: 0, updatedAt: 1 },
    { scopeKey: '2026-10-22|2|Lunch', menuDate: '2026-10-22', unitOid: '2', mealName: 'Lunch', complete: true, discovered: 1, updatedAt: Date.parse('2026-10-22T08:10:00Z') },
    { scopeKey: '2026-10-23|1|Breakfast', menuDate: '2026-10-23', unitOid: '1', mealName: 'Breakfast', complete: true, discovered: 0, updatedAt: 1 },
  ],
});
const ranked = g.rankItems(rows).slice(0, 3);
// Four goal dishes with totals computed from the fixture rows, as the server would; the lighter one keeps the legacy shape (no dish, roles or steps).
function previewPlates() {
  const top = g.rankItems(rows);
  const plate = (goal, title, picks, extra) => {
    const items = picks.map(([i, servings, role]) => Object.assign({ itemOid: top[i].itemOid, itemName: top[i].itemName, servings }, role ? { role } : {}));
    const sum = f => items.reduce((s, x) => s + f(top.find(t => t.itemOid === x.itemOid)) * x.servings, 0);
    return Object.assign({ goal, title, items, totals: { caloriesKcal: sum(r => r.caloriesKcal), proteinG: sum(r => r.proteinG), netCarbsG: sum(r => r.netCarbsG), fatG: sum(r => r.fatG) } }, extra);
  };
  const st = (i, text) => ({ station: top[i].categoryName || '', text });
  return [
    plate('protein', 'Double Protein Breakfast Bowl', [[0, 2, 'protein'], [1, 1, 'base'], [2, 1, 'topping']], { dish: 'bowl',
      steps: [st(1, 'Start with ' + top[1].itemName), st(0, 'Add two scoops of ' + top[0].itemName), st(2, 'Top with ' + top[2].itemName)] }),
    plate('lowcarb', 'Eggs and Greens Plate', [[1, 1, 'main'], [3, 1, 'side']], { dish: 'plate', steps: [st(1, top[1].itemName), st(3, 'Side of ' + top[3].itemName)] }),
    plate('lighter', 'Light start', [[2, 1], [4, 1]]),
    plate('tasty', 'Breakfast Sandwich', [[0, 1, 'protein'], [5, 1, 'base'], [6, 1, 'topping'], [3, 1, 'sauce']], { dish: 'sandwich',
      steps: [st(5, top[5].itemName + ', toasted'), st(0, 'Layer ' + top[0].itemName), { station: '', text: 'Add ' + top[6].itemName + ' and ' + top[3].itemName }] }),
  ];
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
apiStatus:function(){setTimeout(function(){ok({at:Date.now(),units:{1:'open',2:'closed',3:'open'}})},100)},apiDay:function(d){setTimeout(function(){d===__R.day.serviceDate?ok(__R.day):ok(Object.assign({},__R.day,{serviceDate:d,meals:{},mealsByHall:{},complete:false}))},150)},
apiIngredients:function(d,u,m){setTimeout(function(){ok(__R.ingredients[[d,u,m].join('|')]||{})},100)}};return api})()}};</script>`;
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'index.html'), 'utf8').replace('<head>', '<head>' + mock);
fs.writeFileSync(path.join(__dirname, 'preview.html'), html);
console.log('wrote preview.html, meals:', Object.keys(day.meals).length, 'complete:', day.complete);
