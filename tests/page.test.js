// Static checks on the page: removed per-user features stay removed, and the new copy is in place.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const page = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');

test('no Priorities tab, no redo, no write or retired calls', () => {
  for (const s of ['data-tab="prio"', 'data-redo', 'apiSavePriorities', 'apiRedoChef', 'apiSetHall', "call('start'", "call('apiMeal'", 'data-save', 'viewPrio'])
    assert.ok(!page.includes(s), s);
});

test('tab bar is Menu, Picks, Chef and the app opens on Menu', () => {
  const tabs = [...page.matchAll(/<button data-tab="(\w+)"/g)].map(m => m[1]);
  assert.deepStrictEqual(tabs, ['menu', 'picks', 'chef']);
  const labels = [...page.matchAll(/<button data-tab="\w+"[^>]*>[\s\S]*?<\/svg>([^<]+)<\/button>/g)].map(m => m[1]);
  assert.deepStrictEqual(labels, ['Menu', 'Picks', 'Chef']);
  assert.ok(/<button data-tab="menu" class="on">/.test(page));
  assert.ok(page.includes("tab: 'menu'"));
});

test('each tab has an explainer line and Chef names its four goals', () => {
  for (const s of ['Everything served today, by station.', 'Four real dishes the AI built from today', 'Tap one to see how to build it.',
    'Max protein', 'Low carb', 'Lighter', 'Tasty', 'No plate fit a goal today']) assert.ok(page.includes(s), s);
});

test('Chef tiles open a plate sheet', () => {
  assert.ok(page.includes('data-plate=') && page.includes('function openPlateSheet(') && page.includes('function showSheet('));
});

test('Protein Picks title', () => {
  assert.ok(page.includes("'Protein Picks'"));
});

test('the page loads its menu from day files only', () => {
  assert.ok(page.includes("call('apiDay'"));
  assert.ok(page.includes('Net.saveDay(') && page.includes('Net.dayState('));
});

test('Chef sheet shows build steps and dish types, with legacy fallback', () => {
  for (const s of ['How to build it', 'var DISHES', "breakfast: 'Breakfast'", 'p.steps']) assert.ok(page.includes(s), s);
  assert.ok(/count === 1 \? ' item' : ' items'/.test(page)); // legacy plates still show item count
});

test('halls show live status and the meal line opens an Hours sheet', () => {
  for (const s of ['function hallStatus(', "'Closes in '", "'Open till '", "'Opens '", "'Closed today'", 'id="hoursLine" data-hours',
    'function openHoursSheet(', "showSheet('Hours'", 'Break hours may differ.', 'hours: f.hours || null', 'setInterval(function () { if (S.started'])
    assert.ok(page.includes(s), s);
});

test('a fresh closed badge from the dining site overrides posted hours', () => {
  for (const s of ['function badgeClosed(', "'Closed now'", "call('apiStatus')", 'function pollStatus(', '15 * 60 * 1000'])
    assert.ok(page.includes(s), s);
});

test('ingredients payload is read as {i: text, l: label values}', () => {
  assert.ok(page.includes('var sh = Net.ingredientsShape(items); S.ingr[k] = sh.i; S.lbl[k] = sh.l;'));
});

test('Picks copy states the standard ranking and no personal targets', () => {
  assert.ok(page.includes('Today’s items with the most protein per calorie. Lower net carbs rank higher.'));
  for (const s of ['ranked for', 'b.goals', '1,400', '1400', '160 g', 'your goals', 'goals are shared defaults']) assert.ok(!page.includes(s), s);
});

test('food sheet lists label values in label order with the FDA statement and net carbs note', () => {
  const body = page.slice(page.indexOf('function sheetContent('), page.indexOf('function setSheetY('));
  const rows = ['Serving size', 'Calories', 'Total fat', 'Sodium', 'Total carbohydrate', 'Dietary fiber', 'Total sugars', 'Protein'];
  let at = -1;
  for (const r of rows) { const i = body.indexOf("'" + r + "'"); assert.ok(i > at, r); at = i; }
  assert.ok(page.includes('2,000 calories a day is used for general nutrition advice, but calorie needs vary.'));
  assert.ok(page.includes('Net carbs = total carbohydrate − dietary fiber. Not an FDA label value.'));
  assert.ok(page.includes("'Not listed'"));
  assert.ok(page.includes('data-lbl='), 'sodium and sugar fill in when the ingredients payload arrives');
});

test('"<1" label notes apply after the ingredients payload arrives', () => {
  assert.ok(page.includes('data-nk='), 'label rows can be re-rendered with the notes');
});

test('allergen filter UI: header button, switches, banners, Chef guardrail and copy', () => {
  for (const s of ['id="allergenBtn"', 'Hide items that list ', 'Saved on this phone only.',
    'No Chef plate fits your allergen filter today', 'Show hidden', ' hidden by your allergen filter',
    'Allergens as listed by SUNY Oswego Dining on NetNutrition. Recipes and suppliers change, and shared equipment means cross-contact is possible. If you have a food allergy, talk to dining staff or the campus dietitian before eating.',
    'None listed by the dining hall', 'Not available', 'Suggested by AI from items on today’s menu. Check each item’s allergens; the AI does not know about your allergies.',
    'role="switch"', "Net.cacheGet('allergens')", "track('Allergens'"]) assert.ok(page.includes(s), s);
  assert.ok(/id="allergenBtn"[^>]*aria-haspopup="dialog"/.test(page));
});

test('no item is ever called allergen-free or safe', () => {
  for (const s of ['allergen-free', 'Allergen-free', 'safe to eat', 'Safe to eat', 'free of ']) assert.ok(!page.includes(s), s);
});

test('Menu keeps the filter banner and Show hidden when the filter hides every item', () => {
  const body = page.slice(page.indexOf('function viewMenu('), page.indexOf('function spyStations('));
  assert.ok(/if \(!secs\.length\)[^\n]*algBanner\(/.test(body));
});

test('Chef shows the allergen empty state only when the filter hid every plate', () => {
  const body = page.slice(page.indexOf('function viewChef('), page.indexOf('function tomorrowOf('));
  assert.ok(!/algSel\(\)\.length && \(!c \|\|/.test(body));
  assert.ok(body.includes('if (!plates.length) return coverageBanner(meal) + noFit;'));
});

test('first-visit notice, About with disclaimers, per-tab help, footer', () => {
  for (const s of [
    'Oswego Dining is a student-built app. It is not run by SUNY Oswego Auxiliary Services. Menus, nutrition, and allergens come from the dining hall’s NetNutrition site and can change. If you have a food allergy or a medical diet, talk to dining staff or the campus dietitian.',
    '>Got it<', "NOTICE_VERSION = '2026-10-28'", 'Unofficial · Data from SUNY Oswego Dining', 'aria-label="How this tab works"',
    'vpatel4@oswego.edu', 'https://netnutrition.cbord.com/nn-prod/oswego', 'function openAbout(', 'function openHelp(',
    'at least 35 g protein, at most 670 kcal', 'at most 20 g net carbs', 'at most 450 kcal',
    'a live “Closed” badge',
  ]) assert.ok(page.includes(s), s);
  const about = page.slice(page.indexOf('var ABOUT = ['), page.indexOf('function openAbout('));
  let at = -1;
  for (const h of ['Not affiliated', 'Data source and accuracy', 'Allergens and cross-contact', 'Not medical or dietary advice',
    'AI-generated content', 'Privacy', 'Accessibility', 'Contact']) { const i = about.indexOf("'" + h + "'"); assert.ok(i > at, h); at = i; }
});

test('the notice counts as seen however it is closed', () => {
  const body = page.slice(page.indexOf('function maybeNotice('), page.indexOf('function openContact('));
  assert.ok(body.indexOf("Net.cacheSet('notice', NOTICE_VERSION)") !== -1 && body.indexOf("Net.cacheSet('notice'") < body.indexOf('showSheet('));
});

test('sheet body is keyboard-scrollable and focus returns to the first opener', () => {
  assert.ok(/<div class="sheet-body" id="sheetBody" tabindex="0" role="region" aria-labelledby="sheetTitle">/.test(page));
  assert.ok(page.includes("if ($('sheet').hidden) sheet.from = document.activeElement;"));
});

test('accessibility statement names the standard, the automated check date and the manual test in progress', () => {
  for (const s of ['WCAG 2.1 AA', 'Automated checks (axe-core) passed on 2026-10-28', 'Manual screen-reader testing with VoiceOver is in progress',
    'Known limits:']) assert.ok(page.includes(s), s);
});

test('AGENTS.md product rules match the compliance pass', () => {
  const agents = fs.readFileSync(path.join(__dirname, '..', 'AGENTS.md'), 'utf8');
  for (const s of ['1,400 kcal', 'everyone gets the default goals']) assert.ok(!agents.includes(s), s);
  for (const s of ['no write actions', 'feat/contact-form', 'protein per calorie', 'allergen-free']) assert.ok(agents.includes(s), s);
});

// The contact form is parked on the feat/contact-form branch; this release has no write path and no mail scope.
test('no contact form or mail in this release; Report a problem is an email link', () => {
  const manifest = fs.readFileSync(path.join(__dirname, '..', 'src', 'appsscript.json'), 'utf8');
  assert.ok(!manifest.includes('send_mail'));
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'api', 'contact.js')));
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'src')).filter(f => f.endsWith('.js'))) {
    assert.ok(!fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').includes('MailApp'), f);
  }
  for (const s of ["fetch('/api/contact'", 'id="cForm"', '<script id="contact">', 'The contact form sends your message']) assert.ok(!page.includes(s), s);
  assert.ok(page.includes('mailto:vpatel4@oswego.edu?subject='));
  assert.ok(page.includes('Report a problem with this item'));
});

test('Show hidden applies to one meal only and marks revealed items', () => {
  assert.ok(page.includes('ALG.showHiddenScope === scope'));
  assert.ok(page.includes('Hidden by filter'));
  assert.ok(!page.includes('ALG.showHidden ?'));
});

test('the saved allergen selection is not dropped before the switch list arrives', () => {
  const body = page.slice(page.indexOf('function algSel('), page.indexOf('function algFilter('));
  assert.ok(body.includes('switches().length'), 'cache only once switches are known');
});

test('diet labels are attributed to the dining hall', () => {
  assert.ok(page.includes('Dietary (as listed by the dining hall)'));
});

test('filter screens explain missing allergen info, Picks renumber, header says Help', () => {
  for (const s of ['Allergen info hasn’t loaded for this menu yet', 'rankNo', '>Help</button>']) assert.ok(page.includes(s), s);
  assert.ok(!page.includes('>How this works</button>'));
  assert.ok(/data-help aria-haspopup="dialog" aria-label="How this tab works"/.test(page));
});

test('wide screens get a sidebar holding the existing controls', () => {
  for (const s of ['id="controls"', 'id="sideControls"', '@media (min-width:700px)', '@media (min-width:1100px)', '<div class="brand"', 'function placeControls(']) assert.ok(page.includes(s), s);
});

test('wide screens show item lists as card grids', () => {
  const wide = page.slice(page.indexOf('@media (min-width:700px){'));
  assert.ok(wide.includes('grid-template-columns:repeat(auto-fill,minmax(260px,1fr))'));
  assert.ok(page.includes('.row.sel'));
});

test('desktop detail panel: empty state, non-modal, no history entry', () => {
  for (const s of ['Select an item to see its nutrition label, allergens and ingredients.', "S.sheetMode === 'panel'", "setAttribute('aria-modal'", "setAttribute('role'", 'function panelEmpty(']) assert.ok(page.includes(s), s);
  const show = page.slice(page.indexOf('function showSheet('), page.indexOf('function hideSheet('));
  assert.ok(show.indexOf("S.sheetMode === 'panel'") < show.indexOf('history.pushState'), 'panel branch returns before history is touched');
});

test('the docked panel drops aria-modal (not allowed on role=region)', () => {
  const mode = page.slice(page.indexOf('function setSheetMode('), page.indexOf('function closeSheet('));
  const panel = mode.slice(mode.indexOf("if (mode === 'panel')"), mode.indexOf('} else {'));
  assert.ok(panel.includes("removeAttribute('aria-modal')") && !panel.includes("setAttribute('aria-modal'"));
});

// Final review of the responsive layout.
test('review: crossing a breakpoint keeps an open sheet and its focus', () => {
  const mode = page.slice(page.indexOf('function setSheetMode('), page.indexOf('function closeSheet('));
  assert.ok(mode.includes('wasOpen') && mode.includes('showSheet(keep.title'), 'open content is re-shown in the new mode');
});

test('review: no frosted mini bar over the sticky chips on wide screens', () => {
  const wide = page.slice(page.indexOf('@media (min-width:700px){'));
  assert.ok(/\.mini\{display:none\}/.test(wide));
});

test('review: card focus rings are not clipped', () => {
  assert.ok(page.includes('.item:focus-visible,.more:focus-visible,.sw:focus-visible{outline-offset:-2px'));
});

test('review: sidebar comes first in tab order on wide screens', () => {
  assert.ok(page.includes("document.body.insertBefore(nav, document.querySelector('header'))"));
});

test('review: panel focus returns to the latest opener or its selected card', () => {
  const show = page.slice(page.indexOf('function showSheet('), page.indexOf('function hideSheet('));
  assert.ok(show.includes('if (!el.contains(document.activeElement)) sheet.from = document.activeElement;'));
  const hide = page.slice(page.indexOf('function hideSheet('), page.indexOf('function panelEmpty('));
  assert.ok(hide.includes('selButton('));
});

test('review: layout mode comes from the same media queries as the CSS', () => {
  assert.ok(page.includes('(min-width:700px) and (max-width:1099.98px)'));
  const apply = page.slice(page.indexOf('function applyLayout('), page.indexOf('function start('));
  assert.ok(apply.includes("matchMedia('(min-width:1100px)').matches"));
});

test('review: sidebar controls are not styled as tabs; tab toggling only touches tabs', () => {
  assert.ok(page.includes('nav > button{') && page.includes("querySelectorAll('#tabs > button[data-tab]')"));
  assert.ok(!/\n  nav button\.on\{/.test(page));
});

test('review: the docked panel has one landmark', () => {
  const mode = page.slice(page.indexOf('function setSheetMode('), page.indexOf('function closeSheet('));
  assert.ok(mode.includes("$('sheetBody').removeAttribute('role')"));
});

// Desktop polish (owner feedback on the first desktop release).
test('polish: empty detail panel is a designed "No item selected" state', () => {
  assert.ok(page.includes('No item selected'));
  assert.ok(page.includes('class="panel-empty"') && page.includes('panel-empty svg'));
});

test('polish: the selected card outline follows the card radius', () => {
  assert.ok(page.includes('main .group .row.sel{box-shadow:0 0 0 2px var(--accent)}'));
  assert.ok(!page.includes('.row.sel .item{box-shadow'));
});

test('polish: first-visit notice is a centered dimmed dialog on tablet and desktop', () => {
  for (const s of ['id="dlg"', 'id="dlgScrim"', 'role="dialog" aria-modal="true" aria-labelledby="dlgTitle"', 'function showDialog(', 'function closeDialog(']) assert.ok(page.includes(s), s);
  const notice = page.slice(page.indexOf('function maybeNotice('), page.indexOf('function openContact('));
  assert.ok(notice.includes("S.layout !== 'phone'") && notice.includes('showDialog('));
});

test('filter sheet: icons for every switch, a Preferences section, Clear filters', () => {
  const ICON = (page.match(/var ICON = \{([\s\S]*?)\n  \};/) || [])[1] || '';
  for (const id of ['milk', 'eggs', 'fish', 'shellfish', 'treenuts', 'peanuts', 'wheat', 'soy', 'sesame', 'coconut', 'pork', 'gff', 'halal', 'hearthealthy', 'vegan', 'vegetarian'])
    assert.ok(new RegExp('\\b' + id + ':').test(ICON), 'icon ' + id);
  for (const s of ['>Preferences<', 'Show only items marked ', 'data-clear-filters', 'Clear filters', '>Filters</button>', 'Lucide']) assert.ok(page.includes(s), s);
});

test('one meal selection across tabs', () => {
  const click = page.slice(page.indexOf('if (t.dataset.meal)'), page.indexOf('if (t.dataset.day)'));
  assert.ok(click.includes('chooseMeal(t.dataset.meal)'));
  assert.ok(!click.includes("S.tab === 'menu'"), 'the tab no longer decides which meal changes');
  const choose = page.slice(page.indexOf('function chooseMeal('), page.indexOf('function setUnit('));
  assert.ok(choose.includes('S.allFilter.meal = m') && /mealsFor\(S\.unit\)\.indexOf\(m\) !== -1\) S\.meal = m/.test(choose), 'a meal only offered tomorrow leaves today alone');
  const unit = page.slice(page.indexOf('function setUnit('), page.indexOf("document.addEventListener('click'"));
  assert.ok(unit.includes('S.allFilter.meal = S.meal'), 'a hall switch keeps the tabs together');
  assert.ok(unit.includes('Showing '), 'a meal the hall lacks is explained, not silently swapped');
  assert.ok(/list\.indexOf\(S\.meal\) !== -1 \? S\.meal : \(f\.date === S\.date \? pickMeal/.test(page), 'Tomorrow keeps the chosen meal when it is offered');
});
