// Beef classifier ("balanced" rules, spec §3.6). Pure: no Apps Script globals.
// Order: explicit beef → unnamed-animal meats → missing ingredients (allowlist) → clear.

const BEEF_RULES_VERSION = 'b1';

const BEEF_TERMS = [/\bbeef\b(?!steak)/i, /\bbovine\b/i, /\bveal\b/i, /\bbrisket\b/i];
const STEAK = /\bsteaks?\b(?! fries)/i;
const NON_BEEF_STEAK = /\b(portobello|mushroom|cauliflower|tofu|tuna|salmon|swordfish|fish|ham|turkey|pork|chicken)\b/i;
const BURGER_TERMS = /\b(cheese)?burgers?\b|\bhamburgers?\b|\bpatty\b|\bpatties\b/i;
const NON_BEEF_BURGER = /\b(turkey|veggie|vegetable|black bean|bean|chicken|salmon|fish|impossible|plant[- ]based|beyond|portobello|mushroom|tofu|falafel)\b/i;
const UNNAMED_MEATS = /\b(sausages?|hot ?dogs?|franks?|frankfurters?|meatballs?|gyros?|salami|bologna|kielbasa)\b/i;
const NON_BEEF_ANIMALS = /\b(pork|chicken|turkey|lamb|fish|salmon|tuna|shrimp|plant[- ]based|soy|tofu)\b/i;

// Plain single-ingredient foods that may count as clear when the source omits the ingredient list.
const PLAIN_ALLOWLIST = [
  'baby carrots', 'carrots', 'broccoli', 'cauliflower', 'celery', 'cucumber', 'cucumbers', 'romaine', 'lettuce',
  'spinach', 'spring mix', 'kale', 'tomato', 'tomatoes', 'cherry tomatoes', 'grape tomatoes', 'red onion', 'onion',
  'green pepper', 'red pepper', 'peppers', 'button mushroom', 'mushrooms', 'zucchini', 'corn', 'peas', 'beets',
  'black beans', 'chickpeas', 'kidney beans', 'edamame', 'baked tofu', 'tofu', 'brown rice', 'white rice', 'rice',
  'hard boiled egg', 'hard boiled eggs', 'eggs', 'egg whites', 'apple', 'apples', 'banana', 'bananas', 'orange',
  'oranges', 'grapes', 'strawberries', 'blueberries', 'melon', 'cantaloupe', 'honeydew', 'pineapple', 'watermelon',
  'fresh fruit', 'grilled chicken', 'grilled chicken breast', 'plain grilled chicken', 'roasted turkey breast',
  'cottage cheese', 'shredded cheddar', 'feta cheese', 'mozzarella', 'plain greek yogurt', 'greek yogurt', 'milk',
  'skim milk', 'olive oil', 'balsamic vinegar', 'red wine vinegar', 'sunflower seeds', 'almonds', 'walnuts',
];

function normName_(s) { return String(s || '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(); }

function classifyBeef(item) {
  const name = String(item.itemName || '');
  const ingr = String(item.ingredientsRaw || '');
  const hasIngr = item.ingredientStatus === 'ok' && ingr.trim().length > 0;
  const both = name + ' | ' + ingr;

  for (const re of BEEF_TERMS) {
    const m = re.exec(both);
    if (m) return { beefStatus: 'beef', beefReason: 'mentions "' + m[0].toLowerCase() + '"' };
  }
  if (STEAK.test(name) && !NON_BEEF_STEAK.test(name)) return { beefStatus: 'beef', beefReason: 'mentions "steak"' };
  const burger = BURGER_TERMS.exec(name);
  if (burger && !NON_BEEF_BURGER.test(name)) return { beefStatus: 'beef', beefReason: 'burger: "' + burger[0].toLowerCase() + '"' };

  const unnamed = UNNAMED_MEATS.exec(both);
  if (unnamed && !(hasIngr && NON_BEEF_ANIMALS.test(ingr))) {
    return { beefStatus: 'unknown', beefReason: 'animal not named for "' + unnamed[0].toLowerCase() + '"' };
  }

  if (!hasIngr) {
    if (PLAIN_ALLOWLIST.indexOf(normName_(name)) !== -1) return { beefStatus: 'clear', beefReason: 'no ingredient list, name-based' };
    return { beefStatus: 'unknown', beefReason: 'ingredients missing' };
  }
  return { beefStatus: 'clear', beefReason: 'no beef detected in ingredients' };
}
