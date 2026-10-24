// Deterministic, explainable ranking per listed serving. Pure: no Apps Script globals.

function netCarbs(item) {
  if (item.totalCarbsG === null || item.totalCarbsG === undefined || item.fiberG === null || item.fiberG === undefined) return null;
  return Math.max(0, item.totalCarbsG - item.fiberG);
}

function hasScoreInputs(item) {
  return netCarbs(item) !== null &&
    [item.caloriesKcal, item.proteinG, item.fatG].every(v => typeof v === 'number' && !isNaN(v));
}

function isEligible(item) { return item.beefStatus === 'clear' && hasScoreInputs(item); }

function scoreItem(item, goals) {
  const w = CONFIG.rank;
  const nc = netCarbs(item);
  const kcal = item.caloriesKcal;
  const per100 = kcal > 0 ? (item.proteinG / kcal) * 100 : 0;
  // Scale up to the full efficiency bonus at 20g protein per serving, so tiny
  // portions cannot win on their calorie ratio alone. They remain eligible.
  const efficiency = per100 * Math.min(1, item.proteinG / w.efficiencyProteinG);
  const mealKcal = goals.calories * w.mealShare;
  const mealFat = goals.fat * w.mealShare;
  const score = w.protein * item.proteinG + w.proteinPer100 * efficiency - w.netCarbs * nc
    - w.overCalories * Math.max(0, kcal - mealKcal) * 10
    - w.overFat * Math.max(0, item.fatG - mealFat)
    - (nc > goals.netCarbs ? 200 : 0);

  const reasons = [];
  if (item.proteinG >= 10) reasons.push(item.proteinG + 'g protein');
  if (per100 >= 8) reasons.push(per100.toFixed(1) + 'g protein per 100 kcal');
  if (nc <= 5) reasons.push(nc + 'g net carbs');
  if (!reasons.length) reasons.push(item.proteinG + 'g protein, ' + nc + 'g net carbs');
  return { score: Math.round(score * 10) / 10, reasons: reasons.slice(0, 2) };
}

function rankItems(items, goals) {
  return items.filter(isEligible)
    .map(it => Object.assign({}, it, scoreItem(it, goals), { netCarbsG: netCarbs(it) }))
    .sort((a, b) => b.score - a.score || b.proteinG - a.proteinG)
    .map((it, i) => Object.assign(it, { rank: i + 1 }));
}
