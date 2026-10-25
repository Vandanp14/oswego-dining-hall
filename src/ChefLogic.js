// Chef prompt building and output validation. Pure: no Apps Script globals.
// Gemini only picks item ids and serving counts; totals always come from stored nutrition.

// Plate goals, in display order.
var CHEF_GOALS = ['protein', 'lowcarb', 'lighter', 'tasty'];

function chooseChefMode(ranked, cfg) {
  if (!ranked.length) return 'none';
  const good = ranked.filter(r => r.score >= cfg.goodScore).length;
  return good >= cfg.goodMin ? 'normal' : 'mix';
}

// One meal's share of the daily goals.
function chefBudget_(goals, cfg) {
  return {
    calories: Math.round(goals.calories * cfg.mealShare), protein: Math.round(goals.protein * cfg.mealShare),
    netCarbs: Math.round(goals.netCarbs * cfg.mealShare), fat: Math.round(goals.fat * cfg.mealShare),
  };
}

// The rounded limits each goal is held to; the prompt states the same numbers the validator checks.
function goalLimits_(b, cfg) {
  return {
    protein: { minProtein: b.protein, maxCalories: Math.round(b.calories * cfg.proteinCalories) },
    lowcarb: { maxNetCarbs: b.netCarbs, minProtein: Math.round(b.protein * cfg.lowcarbProtein) },
    lighter: { maxCalories: Math.round(b.calories * cfg.lighterCalories), minProtein: Math.round(b.protein * cfg.lighterProteinShare) },
    tasty: { minProtein: b.protein, maxCalories: Math.round(b.calories * cfg.tastyCalories), maxNetCarbs: Math.round(b.netCarbs * cfg.tastyNetCarbs) },
  };
}

function plateMeetsGoal_(goal, totals, budget, cfg) {
  const l = goalLimits_(budget, cfg)[goal];
  if (!l) return false;
  return (l.minProtein === undefined || totals.proteinG >= l.minProtein) &&
    (l.maxCalories === undefined || totals.caloriesKcal <= l.maxCalories) &&
    (l.maxNetCarbs === undefined || totals.netCarbsG <= l.maxNetCarbs);
}

function chefLine_(it) {
  return [it.itemOid, it.itemName, it.servingText || '', it.caloriesKcal + ' kcal', it.proteinG + 'g protein',
    netCarbs(it) + 'g net carbs', it.fatG + 'g fat', it.categoryName || ''].join(' | ');
}

function buildChefRequest(opts) {
  const { mode, hallName, mealName, menuDate, ranked, goals, cfg } = opts;
  const items = ranked.slice(0, cfg.listMax);
  const b = chefBudget_(goals, cfg);
  const l = goalLimits_(b, cfg);
  const prompt = [
    'You are a dining hall chef helping one student pick a plate at ' + hallName + ', ' + mealName + ' on ' + menuDate + '.',
    'A typical meal for them is about ' + b.calories + ' kcal, ' + b.protein + 'g protein, ' + b.netCarbs + 'g net carbs and ' + b.fat + 'g fat.',
    'Build four different plates, one per goal:',
    '- protein: the most protein you can, at least ' + l.protein.minProtein + 'g protein and at most ' + l.protein.maxCalories + ' kcal.',
    '- lowcarb: as few net carbs as possible, at most ' + l.lowcarb.maxNetCarbs + 'g net carbs, with at least ' + l.lowcarb.minProtein + 'g protein.',
    '- lighter: a smaller plate, at most ' + l.lighter.maxCalories + ' kcal, still at least ' + l.lighter.minProtein + 'g protein.',
    '- tasty: foods that go together on one plate (a main with a side, a salad build plus a protein) that a student would enjoy eating; at least ' +
      l.tasty.minProtein + 'g protein, at most ' + l.tasty.maxCalories + ' kcal and ' + l.tasty.maxNetCarbs + 'g net carbs.',
    mode === 'mix' ? 'Few strong single items today, so mix and match components (e.g. a salad bar build plus a protein).' : '',
    'Each plate: 2 to 6 items ONLY from this list, using the exact id; servings is a whole number from 1 to ' + cfg.servingsMax + '; a short appetizing title. Plates may share items but should differ.',
    'Return JSON: {"plates": [{"goal": one of ' + CHEF_GOALS.join('/') + ', "title": short plate name, "items": [{"itemOid": id, "servings": n}]}]}.',
    'Items (id | name | serving | kcal | protein | net carbs | fat | station):',
  ].filter(Boolean).concat(items.map(chefLine_)).join('\n');
  const itemList = { type: 'ARRAY', items: { type: 'OBJECT', properties: { itemOid: { type: 'STRING' }, servings: { type: 'INTEGER' } }, required: ['itemOid', 'servings'] } };
  const schema = {
    type: 'OBJECT',
    properties: {
      plates: {
        type: 'ARRAY',
        items: { type: 'OBJECT', properties: { goal: { type: 'STRING', enum: CHEF_GOALS.slice() }, title: { type: 'STRING' }, items: itemList }, required: ['goal', 'title', 'items'] },
      },
    },
    required: ['plates'],
  };
  return { prompt, schema, itemOids: items.map(it => it.itemOid) };
}

// Known ids only, deduped, servings clamped; totals from stored nutrition.
function plateFrom_(x, itemsById, cfg, dropped) {
  const items = [];
  ((x && Array.isArray(x.items)) ? x.items : []).forEach(y => {
    const it = y && itemsById[String(y.itemOid)];
    if (!it) { dropped.push(String(y && y.itemOid)); return; }
    if (items.some(i => i.itemOid === it.itemOid)) return;
    const servings = Math.min(cfg.servingsMax, Math.max(1, Math.round(Number(y.servings) || 1)));
    items.push({ itemOid: it.itemOid, itemName: it.itemName, servings });
  });
  const sum = f => items.reduce((s, i) => s + f(itemsById[i.itemOid]) * i.servings, 0);
  const totals = { caloriesKcal: sum(i => i.caloriesKcal), proteinG: sum(i => i.proteinG), netCarbsG: sum(i => netCarbs(i)), fatG: sum(i => i.fatG) };
  return { goal: String(x && x.goal), title: String((x && x.title) || 'Chef pick').slice(0, 60), items, totals };
}

// ok means usable output (some plate names a known item); plates are the ones that meet their own goal.
function validateChefOutput(raw, itemsById, cfg, goals) {
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')); } catch (e) { obj = null; }
  }
  const fail = { ok: false, plates: [], title: '', items: [], totals: null, dropped: [] };
  if (!obj || !Array.isArray(obj.plates)) return fail;
  const dropped = [];
  const built = obj.plates.map(x => plateFrom_(x, itemsById, cfg, dropped));
  if (!built.some(p => p.items.length)) return Object.assign(fail, { dropped });
  const budget = chefBudget_(goals, cfg);
  const byGoal = {};
  built.forEach(p => { if (!byGoal[p.goal] && p.items.length && plateMeetsGoal_(p.goal, p.totals, budget, cfg)) byGoal[p.goal] = p; });
  const seen = {};
  const plates = CHEF_GOALS.filter(k => byGoal[k]).map(k => byGoal[k]).filter(p => {
    const sig = p.items.map(i => i.itemOid + ':' + i.servings).sort().join(',');
    if (seen[sig]) return false;
    seen[sig] = true;
    return true;
  });
  const first = plates[0];
  return { ok: true, plates, title: first ? first.title : '', items: first ? first.items : [], totals: first ? first.totals : null, dropped };
}
