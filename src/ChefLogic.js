// Chef prompt building and output validation. Pure: no Apps Script globals.
// Gemini only picks item ids and serving counts; totals always come from stored nutrition.

// Plate goals, in display order.
var CHEF_GOALS = ['protein', 'lowcarb', 'lighter', 'tasty'];
var CHEF_DISHES = ['bowl', 'sandwich', 'wrap', 'salad', 'plate', 'breakfast'];
var CHEF_ROLES = ['main', 'base', 'protein', 'topping', 'sauce', 'side'];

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
    protein: { minProtein: Math.round(b.protein * cfg.proteinProtein), maxCalories: Math.round(b.calories * cfg.proteinCalories) },
    lowcarb: { maxNetCarbs: b.netCarbs, minProtein: Math.round(b.protein * cfg.lowcarbProtein) },
    lighter: { maxCalories: Math.round(b.calories * cfg.lighterCalories), minProtein: Math.round(b.protein * cfg.lighterProteinShare) },
    tasty: { minProtein: Math.round(b.protein * cfg.tastyProtein), maxCalories: Math.round(b.calories * cfg.tastyCalories), maxNetCarbs: Math.round(b.netCarbs * cfg.tastyNetCarbs) },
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
    netCarbs(it) + 'g net carbs', it.fatG + 'g fat'].join(' | ');
}

function chefStationOf_(it) { return it.categoryName || it.courseName || 'Other'; }

// Items under "## Station" headers in the hall's order (unknown stations by name, Other last), rank order within.
function chefMenuLines_(items, stations) {
  const groups = {};
  items.forEach(it => { const s = chefStationOf_(it); (groups[s] = groups[s] || []).push(it); });
  const pos = s => { const i = (stations || []).indexOf(s); return i === -1 ? Infinity : i; };
  return Object.keys(groups)
    .sort((a, b) => (a === 'Other') - (b === 'Other') || pos(a) - pos(b) || a.localeCompare(b))
    .reduce((out, s) => out.concat(['## ' + s], groups[s].map(chefLine_)), []);
}

function buildChefRequest(opts) {
  const { hallName, mealName, menuDate, ranked, goals, cfg, stations } = opts;
  const items = ranked.slice(0, cfg.listCap);
  const b = chefBudget_(goals, cfg);
  const l = goalLimits_(b, cfg);
  const prompt = [
    'You are a dining hall line cook building meals for one student at ' + hallName + ', ' + mealName + ' on ' + menuDate + '.',
    'The student walks between stations and assembles a real dish from what is served: a sandwich, wrap, bowl, salad, a main with sides, or a breakfast plate.',
    'A typical meal for them is about ' + b.calories + ' kcal, ' + b.protein + 'g protein, ' + b.netCarbs + 'g net carbs and ' + b.fat + 'g fat.',
    'Build four different dishes, one per goal:',
    '- protein: the most protein you can, at least ' + l.protein.minProtein + 'g protein and at most ' + l.protein.maxCalories + ' kcal.',
    '- lowcarb: as few net carbs as possible, at most ' + l.lowcarb.maxNetCarbs + 'g net carbs, with at least ' + l.lowcarb.minProtein + 'g protein.',
    '- lighter: a smaller dish, at most ' + l.lighter.maxCalories + ' kcal, still at least ' + l.lighter.minProtein + 'g protein.',
    '- tasty: the dish a student would most enjoy eating; at least ' + l.tasty.minProtein + 'g protein, at most ' + l.tasty.maxCalories + ' kcal and ' + l.tasty.maxNetCarbs + 'g net carbs.',
    'Rules for every dish:',
    '- It must be something a student would order by name ("Turkey Club Wrap", "Jerk Chicken Rice Bowl"), never a pile of parts.',
    '- Use bases (bread, wraps, rice, noodles, greens) to carry proteins. Cheese, condiments, dressings and toppings appear only inside a dish.',
    '- Every dish has a main, or a base plus a protein. Never list a single component on its own.',
    '- Skip drinks and desserts unless they complete a breakfast.',
    '- dish is one of ' + CHEF_DISHES.join('/') + '. Use 2 to ' + cfg.itemsMax + ' items ONLY from the menu below, by exact id; servings is a whole number from 1 to ' + cfg.servingsMax + '; each item has a role: one of ' + CHEF_ROLES.join('/') + '.',
    '- steps: up to ' + cfg.stepsMax + ' short build steps in walking order, each naming the station exactly as in the menu headers and at most ' + cfg.stepMaxChars + ' characters.',
    'Dishes may share items but should differ.',
    'Return JSON: {"plates": [{"goal": one of ' + CHEF_GOALS.join('/') + ', "dish": type, "title": dish name, "items": [{"itemOid": id, "servings": n, "role": role}], "steps": [{"station": station, "text": step}]}]}.',
    'Menu by station (id | name | serving | kcal | protein | net carbs | fat):',
  ].concat(chefMenuLines_(items, stations)).join('\n');
  const itemList = {
    type: 'ARRAY',
    items: { type: 'OBJECT', properties: { itemOid: { type: 'STRING' }, servings: { type: 'INTEGER' }, role: { type: 'STRING', enum: CHEF_ROLES.slice() } }, required: ['itemOid', 'servings', 'role'] },
  };
  const steps = { type: 'ARRAY', items: { type: 'OBJECT', properties: { station: { type: 'STRING' }, text: { type: 'STRING' } }, required: ['text'] } };
  const schema = {
    type: 'OBJECT',
    properties: {
      plates: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { goal: { type: 'STRING', enum: CHEF_GOALS.slice() }, dish: { type: 'STRING', enum: CHEF_DISHES.slice() }, title: { type: 'STRING' }, items: itemList, steps },
          required: ['goal', 'dish', 'title', 'items'],
        },
      },
    },
    required: ['plates'],
  };
  return { prompt, schema, itemOids: items.map(it => it.itemOid) };
}

// Known ids only, deduped, capped at itemsMax, servings clamped, roles and dish type from the fixed lists;
// totals from stored nutrition. Steps are display only: trimmed, capped, and a station not on this meal is blanked.
function plateFrom_(x, itemsById, cfg, dropped, stations) {
  const items = [];
  ((x && Array.isArray(x.items)) ? x.items : []).forEach(y => {
    const it = y && itemsById[String(y.itemOid)];
    if (!it) { dropped.push(String(y && y.itemOid)); return; }
    if (items.length >= cfg.itemsMax || items.some(i => i.itemOid === it.itemOid)) return;
    const servings = Math.min(cfg.servingsMax, Math.max(1, Math.round(Number(y.servings) || 1)));
    const role = CHEF_ROLES.indexOf(y.role) !== -1 ? y.role : 'topping';
    items.push({ itemOid: it.itemOid, itemName: it.itemName, servings, role });
  });
  const sum = f => items.reduce((s, i) => s + f(itemsById[i.itemOid]) * i.servings, 0);
  const totals = { caloriesKcal: sum(i => i.caloriesKcal), proteinG: sum(i => i.proteinG), netCarbsG: sum(i => netCarbs(i)), fatG: sum(i => i.fatG) };
  const steps = ((x && Array.isArray(x.steps)) ? x.steps : [])
    .map(st => ({ station: String((st && st.station) || '').trim(), text: String((st && st.text) || '').trim().slice(0, cfg.stepMaxChars) }))
    .filter(st => st.text)
    .map(st => (stations && stations.indexOf(st.station) === -1 ? { station: '', text: st.text } : st))
    .slice(0, cfg.stepsMax);
  const dish = x && CHEF_DISHES.indexOf(x.dish) !== -1 ? x.dish : 'plate';
  return { goal: String(x && x.goal), dish, title: String((x && x.title) || 'Chef pick').slice(0, 60), items, steps, totals };
}

// A dish, not a pile of parts: a main, or a base carrying a protein.
function dishHasStructure_(items) {
  const has = r => items.some(i => i.role === r);
  return has('main') || (has('base') && has('protein'));
}

// ok means at least one dish has structure and meets its own goal, so a reply of loose parts falls through to the next model.
// parsed tells a well-formed reply with no fitting dish apart from broken output.
function validateChefOutput(raw, itemsById, cfg, goals, stations) {
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')); } catch (e) { obj = null; }
  }
  const fail = { ok: false, plates: [], title: '', items: [], totals: null, dropped: [] };
  if (!obj || !Array.isArray(obj.plates)) return fail;
  const dropped = [];
  const built = obj.plates.map(x => plateFrom_(x, itemsById, cfg, dropped, stations));
  const budget = chefBudget_(goals, cfg);
  const byGoal = {};
  built.forEach(p => {
    if (!byGoal[p.goal] && p.items.length && dishHasStructure_(p.items) && plateMeetsGoal_(p.goal, p.totals, budget, cfg)) byGoal[p.goal] = p;
  });
  const seen = {};
  const plates = CHEF_GOALS.filter(k => byGoal[k]).map(k => byGoal[k]).filter(p => {
    const sig = p.items.map(i => i.itemOid + ':' + i.servings).sort().join(',');
    if (seen[sig]) return false;
    seen[sig] = true;
    return true;
  });
  const first = plates[0];
  return { ok: plates.length > 0, parsed: true, plates, title: first ? first.title : '', items: first ? first.items : [], totals: first ? first.totals : null, dropped };
}
