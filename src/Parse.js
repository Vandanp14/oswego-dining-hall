// Parsers for NetNutrition panels. Pure: no Apps Script globals.

const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };

function isoFromHeading_(text) {
  const m = /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(text);
  if (!m || !MONTHS[m[1].toLowerCase()]) return null;
  const pad = n => String(n).padStart(2, '0');
  return m[3] + '-' + pad(MONTHS[m[1].toLowerCase()]) + '-' + pad(m[2]);
}

// Returns [{menuDate, mealName, menuOid}] in page order.
function parseMenuList(html) {
  const out = [];
  const tokens = /<header[^>]*card-title[^>]*>([\s\S]*?)<\/header>|menuListSelectMenu\((\d+)\);?["']?\s*>([\s\S]*?)<\/a>/g;
  let date = null, m;
  while ((m = tokens.exec(String(html || '')))) {
    if (m[1] !== undefined) date = isoFromHeading_(htmlToText(m[1]));
    else if (date) out.push({ menuDate: date, mealName: htmlToText(m[3]), menuOid: m[2] });
  }
  return out;
}

function parseHallName(html) {
  const m = /Menu List For\s+([^<]+)</.exec(String(html || ''));
  if (m) return htmlToText(m[1]);
  const b = /cbo_nn_navBarUnitDiv[^>]*>([^<]+)</.exec(String(html || ''));
  return b ? htmlToText(b[1]) : null;
}

function parseCourses(html) {
  const out = [];
  const re = /selectCourse\((\d+)\);?["']?\s*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(String(html || '')))) out.push({ courseOid: m[1], courseName: htmlToText(m[2]) });
  return out;
}

// Returns unique items [{itemOid, itemName, categoryName, servingUnit, traits}] in panel order.
// traits: allergen and diet icon titles from the item link, in page order.
// Item ids may be negative (salad bar); rows are either primary or alternate class.
function parseItems(html) {
  const src = String(html || '');
  const categories = {};
  const groupRe = /cbo_nn_itemGroupRow[^>]*toggleCourseItems\(this,\s*(-?\d+)\)[\s\S]*?<div role='button'>([\s\S]*?)<i/g;
  let m;
  while ((m = groupRe.exec(src))) categories[m[1]] = htmlToText(m[2]);

  const out = [];
  const seen = {};
  const rowRe = /<tr[^>]*data-categoryid='(-?\d+)'[^>]*class='cbo_nn_item(?:Primary|Alternate)Row'[^>]*>([\s\S]*?)<\/tr>/g;
  while ((m = rowRe.exec(src))) {
    const row = m[2];
    const link = /getItemNutritionLabelOnClick\(event,\s*(-?\d+)\)[\s\S]*?>([\s\S]*?)<\/a>/.exec(row);
    if (!link || seen[link[1]]) continue;
    seen[link[1]] = true;
    const name = htmlToText(link[2].replace(/<span[\s\S]*?<\/span>/g, ''));
    const traits = [];
    const imgRe = /<img[^>]*\btitle=['"]([^'"]+)['"]/g;
    let t;
    while ((t = imgRe.exec(link[2]))) traits.push(htmlToText(t[1]));
    const unit = /<\/a><\/td><td class='align-middle'>([^<]*)<\/td>/.exec(row);
    out.push({ itemOid: link[1], itemName: name, categoryName: categories[m[1]] || null, servingUnit: unit ? htmlToText(unit[1]) || null : null, traits });
  }
  return out;
}
