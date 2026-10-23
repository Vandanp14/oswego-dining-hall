// Live read-only smoke test against NetNutrition: node tests/live/smoke.js
const { loadGas } = require('../load');
const { curlHttp } = require('./curlHttp');

const g = loadGas(['Config.js', 'Html.js', 'Parse.js', 'Label.js', 'NnClient.js']);
const c = g.createNnClient(curlHttp);
c.start();
for (const u of g.CONFIG.units) {
  const unit = c.selectUnit(u.unitOid);
  console.log(u.unitOid, unit.hallName, 'menus:', unit.menus.length, 'dates:', [...new Set(unit.menus.map(m => m.menuDate))].join(','));
  const m = unit.menus[0];
  const sel = c.selectMenu(m.menuOid);
  if (sel.kind === 'courses') {
    console.log('  ', m.mealName, 'courses:', sel.courses.length);
    const items = c.selectCourse(sel.courses.find(x => x.courseName === 'Entree').courseOid);
    console.log('   Entree items:', items.map(i => i.itemName).join('; '));
    const l = g.parseLabel(c.label(items[0].itemOid));
    console.log('   label:', l.itemName, l.caloriesKcal, 'kcal', l.nutritionStatus, l.ingredientStatus);
  } else {
    console.log('  ', m.mealName, 'items:', sel.items.length);
    const l = g.parseLabel(c.label(sel.items[0].itemOid));
    console.log('   label:', l.itemName, l.caloriesKcal, 'kcal', l.proteinG, 'g protein', l.nutritionStatus, l.ingredientStatus);
  }
}
