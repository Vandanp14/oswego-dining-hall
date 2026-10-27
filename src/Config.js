// Project configuration. Pure: no Apps Script globals.

var CONFIG = {
  root: 'https://netnutrition.cbord.com',
  path: '/nn-prod/oswego',
  timeZone: 'America/New_York',
  goals: { calories: 1400, protein: 160, netCarbs: 50, fat: 62 },
  goalLimits: { calories: 6000, protein: 400, netCarbs: 500, fat: 300 },
  retentionDays: 3,
  serviceDayRolloverMinutes: 180,
  // Meal end times (minutes after midnight) used when picking the current meal.
  mealEnds: { 'Breakfast': 630, 'Brunch': 840, 'Lunch': 930, 'Dinner': 1200, 'Late Night': 1620 },
  // Favor lean protein; keep carbs secondary and excess-calorie/fat penalties modest.
  rank: { protein: 1.5, proteinPer100: 6, efficiencyProteinG: 20, netCarbs: 1, overCalories: 0.02, overFat: 0.3, mealShare: 1 / 3 },
  chef: { goodMin: 3, goodScore: 40, mealShare: 1 / 3, servingsMax: 3, minGapMs: 7000, redoCooldownMs: 120000, redoDailyCap: 50,
    // The whole eligible menu goes to Gemini so bases (bread, wraps, rice) are there to build dishes; listCap guards a broken scrape.
    listCap: 400, itemsMax: 8, stepsMax: 6, stepMaxChars: 80,
    proteinProtein: 0.8, proteinCalories: 1.3, lowcarbProtein: 0.7, lighterCalories: 0.85, lighterProteinShare: 0.5,
    tastyProtein: 0.6, tastyCalories: 1.6, tastyNetCarbs: 2.5 },
  geminiModels: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'],
  units: [
    { unitOid: '1', hallName: 'Lakeside Dining Hall' },
    { unitOid: '2', hallName: 'Cooper Dining Hall' },
    { unitOid: '3', hallName: 'Pathfinder Dining Hall' },
  ],
  labelCacheMs: 20 * 3600 * 1000,
  itemBatch: 40,
  staleJobMs: 10 * 60 * 1000,
  parserVersion: 'p3',
  workBudgetMs: 4.5 * 60 * 1000,
  // Scrape today and tomorrow only; the student never looks further ahead.
  syncDays: 2,
  // Apps Script allows ~20,000 UrlFetch calls a day; scraping stops here so Chef keeps the rest.
  scrapeFetchBudget: 17000,
};
