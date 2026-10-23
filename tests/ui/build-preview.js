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
store.save('ChefPicks', [{ scopeKey: '2026-10-22|1|Breakfast', mode: 'normal', title: 'Protein-first breakfast', status: 'ok',
  itemsJson: JSON.stringify(ranked.map((r, i) => ({ itemOid: r.itemOid, itemName: r.itemName, servings: i === 0 ? 2 : 1 }))),
  totalsJson: JSON.stringify({ caloriesKcal: 610, proteinG: 74, netCarbsG: 9, fatG: 21 }), generatedAt: 1 }]);
const responses = {
  apiBootstrap: g.apiBootstrapImpl_(store, { iso: '2026-10-22', minutes: 8 * 60 }),
  meals: {
    '2026-10-22|1|Breakfast': g.mealPayload_(g.apiMealImpl_(store, '2026-10-22', '1', 'Breakfast')),
    '2026-10-22|1|Lunch': g.mealPayload_(g.apiMealImpl_(store, '2026-10-22', '1', 'Lunch')),
    '2026-10-22|1|Dinner': g.mealPayload_(g.apiMealImpl_(store, '2026-10-22', '1', 'Dinner')),
    '2026-10-22|2|Lunch': g.mealPayload_(g.apiMealImpl_(store, '2026-10-22', '2', 'Lunch')),
  },
  ingredients: {
    '2026-10-22|1|Breakfast': g.ingredientsPayload_(g.apiMealImpl_(store, '2026-10-22', '1', 'Breakfast')),
    '2026-10-22|1|Lunch': g.ingredientsPayload_(g.apiMealImpl_(store, '2026-10-22', '1', 'Lunch')),
    '2026-10-22|1|Dinner': g.ingredientsPayload_(g.apiMealImpl_(store, '2026-10-22', '1', 'Dinner')),
    '2026-10-22|2|Lunch': g.ingredientsPayload_(g.apiMealImpl_(store, '2026-10-22', '2', 'Lunch')),
  },
};
const mock = `<script>window.__R=${JSON.stringify(responses)};window.google={script:{run:(function mk(ok,fail){var api={withSuccessHandler:function(f){return mk(f,fail)},withFailureHandler:function(f){return mk(ok,f)},
apiBootstrap:function(){setTimeout(function(){ok(__R.apiBootstrap)},150)},
apiStart:function(){setTimeout(function(){ok({boot:__R.apiBootstrap,unitOid:'1',mealName:'Breakfast',meal:__R.meals['2026-10-22|1|Breakfast']})},150)},
apiMeal:function(d,u,m){setTimeout(function(){var r=__R.meals[[d,u,m].join('|')];r?ok(r):ok({menuDate:d,unitOid:u,mealName:m,picks:[],all:[],chef:null,coverage:{scraped:false,complete:false,discovered:0}})},150)},
apiIngredients:function(d,u,m){setTimeout(function(){ok(__R.ingredients[[d,u,m].join('|')]||{})},100)},
apiSetHall:function(){setTimeout(function(){ok({ok:true})},0)},
apiRedoChef:function(){setTimeout(function(){ok({error:'Try again in 87s'})},300)},
apiSavePriorities:function(gl){setTimeout(function(){ok({goals:gl})},150)}};return api})()}};</script>`;
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'index.html'), 'utf8').replace('<head>', '<head>' + mock);
fs.writeFileSync(path.join(__dirname, 'preview.html'), html);
console.log('wrote preview.html, picks:', responses.meals['2026-10-22|1|Breakfast'].all.filter(i => i.rank).length);
