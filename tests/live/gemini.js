// Live Chef check: node tests/live/gemini.js  (reads bare key from .env, never prints it)
const fs = require('fs');
const path = require('path');
const { loadGas } = require('../load');
const { curlHttp } = require('./curlHttp');

const key = fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8').trim().replace(/^GEMINI_API_KEY=/, '');
const g = loadGas(['Config.js', 'Rank.js', 'ChefLogic.js', 'Gemini.js']);
const mk = (id, name, kcal, p, c, f, fat, cat) => ({ itemOid: id, itemName: name, servingText: '1 serving', caloriesKcal: kcal, proteinG: p, totalCarbsG: c, fiberG: f, fatG: fat, beefStatus: 'clear', categoryName: cat });
const items = [
  mk('-4209', 'Baby Carrots', 10, 0, 2, 0, 0, 'Station - Salad'), mk('-4300', 'Romaine', 5, 0, 1, 1, 0, 'Station - Salad'),
  mk('-4301', 'Baked Tofu', 90, 10, 2, 1, 5, 'Station - Salad'), mk('-4302', 'Hard Boiled Eggs', 70, 6, 0, 0, 5, 'Station - Salad'),
  mk('-4303', 'Black Beans', 110, 7, 20, 7, 0, 'Station - Salad'), mk('-4304', 'Balsamic Vinaigrette', 60, 0, 3, 0, 5, 'Station - Salad'),
  mk('301', 'Mac and Cheese', 450, 14, 50, 2, 20, 'Entree'),
];
const goals = g.CONFIG.goals;
const ranked = g.rankItems(items, goals);
const mode = g.chooseChefMode(ranked, g.CONFIG.chef);
const req = g.buildChefRequest({ mode, hallName: 'Cooper Dining Hall', mealName: 'Lunch', menuDate: '2026-10-22', ranked, eligible: ranked, goals, cfg: g.CONFIG.chef });
const byId = {};
ranked.filter(r => req.itemOids.includes(r.itemOid)).forEach(r => { byId[r.itemOid] = r; });
const t0 = Date.now();
const out = g.geminiGenerate_(req, curlHttp, key, g.CONFIG.geminiModels);
const v = g.validateChefOutput(out.text, byId, g.CONFIG.chef);
console.log('mode', mode, 'model', out.model, (Date.now() - t0) + 'ms');
console.log(JSON.stringify(v, null, 1));
