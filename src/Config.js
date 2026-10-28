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
  // Regular semester hours in NetNutrition's own wording, used until the live page has been read.
  hoursFallback: {
    1: ['Breakfast (Monday - Friday 7:30 am - 10:00 am)', 'Lunch (Monday - Friday 11:00 am - 2:00 pm)',
      'Brunch (Saturday - Sunday 10:00 am - 2:00 pm)', 'Global Faire (Sunday - Thursday 3:00 pm - 8:00 pm)',
      'Dinner (Monday - Sunday 4:30 pm - 8:00 pm)', 'Pizza and Deli (Friday - Saturday 3:00 pm - 8:00 pm)'],
    2: ['Lunch (Monday - Friday 10:30 am - 2:30 pm)', 'Brunch (Saturday - Sunday 10:00 am - 3:00 pm)',
      'Dinner (Monday - Sunday 4:30 pm - 7:00 pm)', 'Late Night (Sunday - Thursday 8:00 pm - 10:30 pm)',
      'The Creamery (Sunday - Thursday 4:30 pm - 10:30 pm, Friday - Saturday 4:30 pm - 8:30 pm)'],
    3: ['Breakfast (Monday - Friday 7:00 am - 10:00 am)', 'Continental Breakfast (Monday - Friday 10:00 am - 11:00 am)',
      'Lunch (Monday - Friday 11:00 am - 3:00 pm)', 'Brunch (Saturday - Sunday 9:00 am - 2:00 pm)',
      'Dinner (Monday - Thursday 4:30 pm - 7:30 pm, Friday - Sunday 4:30 pm - 7:00 pm)'],
  },
  hoursMaxAgeMs: 6 * 3600 * 1000,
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
  // Bump to rediscover every scraped meal once so allergen and diet icons are captured again.
  traitsVersion: 't1',
  workBudgetMs: 4.5 * 60 * 1000,
  // Scrape today and tomorrow only; the student never looks further ahead.
  syncDays: 2,
  // Apps Script allows ~20,000 UrlFetch calls a day; scraping stops here so Chef keeps the rest.
  scrapeFetchBudget: 17000,
};
