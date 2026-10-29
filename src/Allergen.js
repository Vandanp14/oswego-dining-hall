// Allergen classifier (spec §1, §3). Pure: no Apps Script globals.
// NetNutrition marks allergens as item icons; their titles are the source. Ingredient keywords catch
// items the dining site forgot to tag, so they lean toward over-matching: hiding too much is the safe side.

// Filter switches: the FDA major nine plus Coconut, which NetNutrition tags on its own.
// nn: icon names (suffix removed) that turn the switch on; kw: word-bounded ingredient patterns.
var ALLERGEN_SWITCHES = [
  { id: 'milk', label: 'Milk', nn: ['Milk', 'Dairy'], kw: ['milk', 'cheeses?', 'butter', 'cream', 'whey', 'casein(?:ate)?', 'yogh?urt', 'lactose', 'ghee'] },
  { id: 'eggs', label: 'Eggs', nn: ['Eggs', 'Egg'], kw: ['eggs?', 'albumin', 'mayonnaise', 'mayo', 'meringue'] },
  { id: 'fish', label: 'Fish', nn: ['Fish'], kw: ['fish', 'salmon', 'tuna', 'cod', 'tilapia', 'pollock', 'anchov(?:y|ies)', 'haddock'] },
  { id: 'shellfish', label: 'Shellfish', nn: ['Shellfish', 'Crustacean Shellfish', 'Crustacean', 'Crustaceans', 'Shrimp'],
    kw: ['shrimps?', 'crabs?', 'lobsters?', 'crayfish', 'prawns?', 'scallops?', 'clams?', 'mussels?', 'oysters?'] },
  { id: 'treenuts', label: 'Tree Nuts', note: 'Includes coconut', nn: ['Tree Nuts', 'Tree Nut', 'Coconut'],
    kw: ['almonds?', 'cashews?', 'walnuts?', 'pecans?', 'pistachios?', 'hazelnuts?', 'macadamias?', 'coconut', 'brazil nuts?', 'pine nuts?'] },
  { id: 'peanuts', label: 'Peanuts', nn: ['Peanut', 'Peanuts'], kw: ['peanuts?', 'groundnuts?', 'arachis'] },
  { id: 'wheat', label: 'Wheat', nn: ['Wheat'], kw: ['wheat', 'flour', 'semolina', 'couscous', 'seitan', 'durum', 'farina', 'bulgur'] },
  { id: 'soy', label: 'Soy', nn: ['Soy', 'Soybean', 'Soybeans'], kw: ['soy', 'soya', 'soybeans?', 'tofu', 'edamame', 'tempeh', 'miso', 'lecithin'] },
  { id: 'sesame', label: 'Sesame', nn: ['Sesame'], kw: ['sesame', 'tahini'] },
  { id: 'coconut', label: 'Coconut', nn: ['Coconut'], kw: ['coconut', 'copra'] },
  // Not FDA major allergens: "hide" switches the app offers too (NetNutrition lists Pork; Beef is the owner's rule).
  // group 'meat' puts them under their own heading so they are never presented as official allergens.
  { id: 'pork', label: 'Pork', group: 'meat', nn: ['Pork'], kw: ['pork', 'bacon', 'ham', 'prosciutto', 'pancetta', 'lard', 'chorizo', 'pepperoni'] },
  { id: 'beef', label: 'Beef', group: 'meat', nn: ['Beef'], kw: ['beef', 'veal', 'brisket', 'bovine'] },
];

// Preference filters, as NetNutrition lists them: "show only items the dining hall marks with this".
var PREFERENCE_SWITCHES = [
  { id: 'gff', label: 'Gluten Free Friendly', nn: ['Gluten Free Friendly', 'Gluten Free'] },
  { id: 'halal', label: 'Halal', nn: ['Halal'] },
  { id: 'hearthealthy', label: 'Heart Healthy', nn: ['Heart Healthy'] },
  { id: 'vegan', label: 'Vegan', nn: ['Vegan'] },
  { id: 'vegetarian', label: 'Vegetarian', nn: ['Vegetarian'] },
];

const ALLERGEN_NAMES_ = ALLERGEN_SWITCHES.reduce((out, s) => out.concat(s.nn.map(n => n.toLowerCase())), []);

// Icon titles in page order → {allergens, diet}. Unknown titles are kept, never dropped.
function splitTraits(titles) {
  const allergens = [], diet = [];
  (titles || []).forEach(t => {
    const title = String(t || '').trim();
    if (!title) return;
    const name = title.replace(/\s+Allergen$/i, '').trim();
    const isAllergen = /allergen/i.test(title) || ALLERGEN_NAMES_.indexOf(name.toLowerCase()) !== -1;
    const list = isAllergen ? allergens : diet;
    if (list.indexOf(name) === -1) list.push(name);
  });
  return { allergens, diet };
}

// Display names → switch ids whose icon names include them.
function switchesForNames(names) {
  const lower = (names || []).map(n => String(n).toLowerCase());
  return ALLERGEN_SWITCHES.filter(s => s.nn.some(n => lower.indexOf(n.toLowerCase()) !== -1)).map(s => s.id);
}

// Switch ids whose keywords appear in the ingredient text.
function inferredSwitches(ingredientsRaw) {
  const text = String(ingredientsRaw || '');
  if (!text.trim()) return [];
  return ALLERGEN_SWITCHES.filter(s => new RegExp('\\b(?:' + s.kw.join('|') + ')\\b', 'i').test(text)).map(s => s.id);
}
