// Chef prompt building and output validation. Pure: no Apps Script globals.
// Gemini only picks item ids and serving counts; totals always come from stored nutrition.

function chooseChefMode(ranked, cfg) {
  if (!ranked.length) return 'none';
  const good = ranked.filter(r => r.score >= cfg.goodScore).length;
  return good >= cfg.goodMin ? 'normal' : 'mix';
}

function chefLine_(it, withCategory) {
  return [it.itemOid, it.itemName, it.servingText || '', it.caloriesKcal + ' kcal', it.proteinG + 'g protein',
    netCarbs(it) + 'g net carbs', it.fatG + 'g fat'].concat(withCategory ? [it.categoryName || ''] : []).join(' | ');
}

function buildChefRequest(opts) {
  const { mode, hallName, mealName, menuDate, ranked, eligible, goals, cfg } = opts;
  const items = mode === 'normal' ? ranked.slice(0, cfg.topN) : eligible;
  const budget = {
    calories: Math.round(goals.calories * cfg.mealShare), protein: Math.round(goals.protein * cfg.mealShare),
    netCarbs: Math.round(goals.netCarbs * cfg.mealShare), fat: Math.round(goals.fat * cfg.mealShare),
  };
  const prompt = [
    'You are a dining hall chef helping one student pick a plate at ' + hallName + ', ' + mealName + ' on ' + menuDate + '.',
    'Goal for this meal: about ' + budget.calories + ' kcal, at least ' + budget.protein + 'g protein, at most ' + budget.netCarbs + 'g net carbs, about ' + budget.fat + 'g fat.',
    mode === 'mix'
      ? 'Few strong single items today. Build a mix-and-match plate (e.g. a salad bar build plus a protein) from the components below.'
      : 'Combine the best of these top-ranked items into one plate.',
    'Choose 2 to 6 items ONLY from this list, using the exact id. Servings is a whole number from 1 to ' + cfg.servingsMax + '.',
    'Return JSON: {"title": short plate name, "items": [{"itemOid": id, "servings": n}]}.',
    'Items (id | name | serving | kcal | protein | net carbs | fat' + (mode === 'mix' ? ' | station' : '') + '):',
  ].concat(items.map(it => chefLine_(it, mode === 'mix'))).join('\n');
  const schema = {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      items: { type: 'ARRAY', items: { type: 'OBJECT', properties: { itemOid: { type: 'STRING' }, servings: { type: 'INTEGER' } }, required: ['itemOid', 'servings'] } },
    },
    required: ['title', 'items'],
  };
  return { prompt, schema, itemOids: items.map(it => it.itemOid) };
}

function validateChefOutput(raw, itemsById, cfg) {
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')); } catch (e) { obj = null; }
  }
  const fail = { ok: false, title: '', items: [], totals: null, dropped: [] };
  if (!obj || !Array.isArray(obj.items)) return fail;
  const dropped = [];
  const items = [];
  obj.items.forEach(x => {
    const it = x && itemsById[String(x.itemOid)];
    if (!it) { dropped.push(String(x && x.itemOid)); return; }
    if (items.some(i => i.itemOid === it.itemOid)) return;
    const servings = Math.min(cfg.servingsMax, Math.max(1, Math.round(Number(x.servings) || 1)));
    items.push({ itemOid: it.itemOid, itemName: it.itemName, servings });
  });
  if (!items.length) return Object.assign(fail, { dropped });
  const sum = f => items.reduce((s, i) => s + f(itemsById[i.itemOid]) * i.servings, 0);
  const totals = { caloriesKcal: sum(i => i.caloriesKcal), proteinG: sum(i => i.proteinG), netCarbsG: sum(i => netCarbs(i)), fatG: sum(i => i.fatG) };
  return { ok: true, title: String(obj.title || 'Chef pick').slice(0, 60), items, totals, dropped };
}
