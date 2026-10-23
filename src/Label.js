// Nutrition label parser. Pure: no Apps Script globals.
// Values are per listed serving. Missing or "NA" stays null; "< 1g" becomes 0 with a note.

const LABEL_FIELDS = [
  ['totalFat', 'fatG', /Total\s+Fat/],
  ['sodium', 'sodiumMg', /Sodium/],
  ['carbs', 'totalCarbsG', /Total\s+Carbohydrate/],
  ['fiber', 'fiberG', /Dietary\s+Fiber/],
  ['sugar', 'sugarG', /(?:Total\s+)?Sugars/],
  ['protein', 'proteinG', /Protein/],
];

function labelValue_(text, labelRe, key, notes) {
  const re = new RegExp(labelRe.source + '\\s+(<\\s*)?(\\d+(?:\\.\\d+)?|NA)(?![\\d.])');
  const m = re.exec(text);
  if (!m || m[2] === 'NA') return null;
  if (m[1]) { notes.push(key + '<' + m[2]); return 0; }
  return Number(m[2]);
}

function parseLabel(html) {
  const src = String(html || '');
  const notes = [];
  const result = {
    itemName: null, servingText: null, caloriesKcal: null, proteinG: null, totalCarbsG: null,
    fiberG: null, fatG: null, sugarG: null, sodiumMg: null, ingredientsRaw: '',
    nutritionStatus: 'missing', ingredientStatus: 'missing', notes: notes,
  };
  if (src.indexOf('nutritionLabel') === -1) return result;

  const header = /cbo_nn_LabelHeader'?"?>([\s\S]*?)<\/td>/.exec(src);
  if (header) result.itemName = htmlToText(header[1]);
  const text = htmlToText(src);

  const serving = /Serving Size:\s*(.*?)\s*(?:Amount Per Serving|Calories\b|$)/.exec(text);
  if (serving && serving[1]) result.servingText = serving[1];

  LABEL_FIELDS.forEach(([, key, re]) => { result[key] = labelValue_(text, re, key, notes); });
  const cal = /Calories(?!\s+from)\s+(\d+(?:\.\d+)?|NA)\b/.exec(text);
  result.caloriesKcal = cal && cal[1] !== 'NA' ? Number(cal[1]) : null;

  const macros = ['proteinG', 'totalCarbsG', 'fatG'];
  if (macros.every(k => result[k] === null)) {
    result.caloriesKcal = null;
    result.nutritionStatus = 'missing';
  } else if (['caloriesKcal', 'proteinG', 'totalCarbsG', 'fiberG', 'fatG'].some(k => result[k] === null)) {
    result.nutritionStatus = 'partial';
  } else {
    result.nutritionStatus = 'ok';
  }

  const ing = /Ingredients:\s*([\s\S]*?)\s*(?:\b(?:Allergens|Contains):|$)/.exec(text);
  if (ing && ing[1].trim()) {
    result.ingredientsRaw = ing[1].trim();
    result.ingredientStatus = 'ok';
  }
  return result;
}
