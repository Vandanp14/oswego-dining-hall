// Structural checks that My Plate is wired into the page. Browser behavior is checked by tests/ui/my-plate.check.js.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const page = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const between = (a, b) => {
  const i = page.indexOf(a), j = page.indexOf(b, i);
  assert.ok(i !== -1 && j !== -1, a + ' … ' + b);
  return page.slice(i, j);
};
const uiCode = () => between('// ---- My Plate: temporary', '// ---- End My Plate ----');

test('the helper block loads before the main UI closure', () => {
  assert.ok(page.indexOf('<script id="my-plate">') !== -1);
  assert.ok(page.indexOf('<script id="my-plate">') < page.indexOf("'use strict';\n  // days: day files"));
});

test('My Plate is a header control, not a fourth tab', () => {
  assert.strictEqual((page.match(/<button data-tab="/g) || []).length, 3);
  assert.ok(/<div id="controls">[\s\S]*?<button[^>]*data-my-plate[ >][\s\S]*?<\/div>\s*<\/header>/.test(page));
});

test('food details gain a labeled servings control and a distinct add action', () => {
  const body = between('function sheetContent(', 'function setSheetY(');
  assert.ok(body.includes('data-my-plate-add'));
  assert.ok(body.includes('<label for="mpServings">Servings</label>'));
  assert.ok(!between('function itemCard(', '// ---- Food details sheet').includes('data-my-plate-add'), 'no quick-add inside the whole-row button');
});

test('Chef plates keep their own attribute and opener', () => {
  assert.ok(page.includes('function openPlateSheet(') && page.includes('function openMyPlateSheet('));
  assert.ok(page.includes('data-plate="') && !uiCode().includes('data-plate='));
});

test('plate rows show the source serving text and named controls', () => {
  const body = between('function plateRow(', 'function myPlateBody(');
  assert.ok(body.includes('servingText'));
  assert.ok(body.includes('Remove ') && body.includes('Servings of '));
});

test('the exact plate statements are in the page', () => {
  for (const s of ['Add foods from the menu to see your meal totals.', 'Estimated from the dining hall’s listed servings. Actual portions and recipes may vary.',
    'Net carbs = total carbohydrate − dietary fiber. Not an FDA label value.', '2,000 calories a day is used for general nutrition advice, but calorie needs vary.',
    'Temporary on this tab. Resets at the next 3 a.m. Eastern service-day change.', 'Your plate works, but may be lost when you refresh.',
    'Some plate items are hidden by your current filters.', 'No longer listed in the refreshed menu', 'Add hidden item?', 'Replace plate', 'Keep current plate'])
    assert.ok(page.includes(s), s);
});

test('expiry is checked before the resume early return and in the visible-page tick', () => {
  const resume = between('function resume()', '// Live badges from the dining site');
  assert.ok(resume.indexOf('checkMyPlateExpiry(') !== -1 && resume.indexOf('checkMyPlateExpiry(') < resume.indexOf('if (!S.boot) return;'));
  const tick = between('// Hall status counts down while the app is open.', "document.addEventListener('visibilitychange'");
  assert.ok(tick.indexOf('checkMyPlateExpiry(') !== -1 && tick.indexOf('checkMyPlateExpiry(') < tick.indexOf('S.started'));
  assert.ok(between('function openMyPlateSheet(', '}').includes('checkMyPlateExpiry('));
});

test('plate code sends nothing anywhere and uses no long-lived storage', () => {
  const code = uiCode();
  for (const banned of ['track(', "call('", 'fetch(', 'localStorage', 'cacheSet', 'mealFor(', 'dayFor(', 'loadDay(']) assert.ok(!code.includes(banned), banned);
  const helper = between('<script id="my-plate">', '</script>');
  for (const banned of ['localStorage', 'fetch(', 'document.', 'XMLHttpRequest']) assert.ok(!helper.includes(banned), banned);
});

test('storage is reached only through a guarded adapter', () => {
  assert.ok(/try \{ return window\.sessionStorage \|\| null; \} catch \(e\) \{ return null; \}/.test(page));
  assert.strictEqual((page.match(/window\.sessionStorage/g) || []).length, 1);
});

test('privacy copy explains temporary tab storage without promising deletion on close', () => {
  const about = between('var ABOUT = [', 'function openAbout(');
  assert.ok(about.includes('My Plate'));
  assert.ok(!/deleted when you close|erased when you close|cleared when you close/i.test(about));
  assert.ok(page.includes("'Last updated ' + ABOUT_UPDATED"));
});

test('the print region is outside the app and hidden on screen', () => {
  assert.ok(/<div id="myPlatePrint"><\/div>\s*<script>window\.__BOOT/.test(page) || page.includes('<div id="myPlatePrint"></div>'));
  assert.ok(/#myPlatePrint\{display:none\}/.test(page));
  const css = between('@media print{', '</style>');
  for (const s of ['html.mp-printing body>*:not(#myPlatePrint){display:none!important}', 'html.mp-printing #myPlatePrint{display:block', 'break-inside:avoid', 'overflow:visible!important']) assert.ok(css.includes(s), s);
});

test('print is built from text nodes, runs from the gesture, and never touches the plate on cleanup', () => {
  const build = between('function buildMyPlatePrint(', 'function printMyPlate(');
  assert.ok(build.includes('textContent') && !build.includes('innerHTML'));
  const print = between('function printMyPlate(', 'function cleanMyPlatePrint(');
  assert.ok(print.indexOf('buildMyPlatePrint(') < print.indexOf('window.print()'));
  assert.ok(print.includes('catch'));
  const clean = between('function cleanMyPlatePrint(', '// ---- End My Plate ----');
  assert.ok(!/plateSession|plateWrite/.test(clean));
  assert.ok(page.includes("window.addEventListener('afterprint', cleanMyPlatePrint)"));
  assert.ok(page.includes('Intl.DateTimeFormat') && page.includes("timeZone: 'America/New_York'"));
});

test('export action is labeled for what browsers can actually do', () => {
  assert.ok(page.includes('Print / Save PDF'));
  assert.ok(!/Download PDF|PDF saved|Saved as PDF/.test(page));
});

test('the print limit note covers any embedded frame and any installed app', () => {
  const body = between('function plateLimitNote(', 'function plateStamp(');
  assert.ok(body.includes('window.top !== window'), 'Apps Script serves the page in a frame even when boot data is null');
  assert.ok(body.includes('display-mode: standalone') && body.includes('navigator.standalone'));
});

test('quick repeat taps are guarded and taps are not delayed by double-tap zoom', () => {
  assert.ok(/\.mp-rm\{[^}]*touch-action:manipulation/.test(page) || /\.btn,\.mp-rm\{touch-action:manipulation\}/.test(page));
  const body = between('function removeFromMyPlate(', 'function clearMyPlate(');
  assert.ok(body.includes('mp.removedAt'));
});

test('crossing a sheet-mode breakpoint repaints plate values', () => {
  const body = between('function setSheetMode(', 'function closeSheet(');
  assert.ok(body.includes('refreshMyPlate()') && body.includes('mpServings'));
});

test('header actions are real buttons, separate from the hours row', () => {
  assert.ok(/<button class="hrs num" id="hoursLine"[^>]*><\/button><div class="acts"><button class="act" id="allergenBtn"[^>]*>[^<]*<\/button><button class="act" id="myPlateBtn"/.test(page));
  assert.ok(/\.act\{[^}]*min-height:44px/.test(page));
  assert.ok(/\.act:active\{[^}]*transform:scale\(\.96\)/.test(page));
  assert.ok(/\.act:active,[^{]*\{transform:none\}/.test(page), 'reduced motion drops the press scale');
  assert.ok(page.includes("'act-n'") || page.includes('class="act-n'), 'a count badge');
  for (const name of ['sliders', 'utensils']) assert.ok(new RegExp(name + ": '<").test(page), name);
});

test('phone tab bar floats, with My Plate joined to it as one surface', () => {
  const phone = between('@media not all and (min-width:700px){', '@media (min-width:700px){');
  assert.ok(/nav\{[^}]*border-radius/.test(phone), 'capsule on phones');
  assert.ok(phone.includes('env(safe-area-inset-bottom'));
  assert.ok(/#myPlateBtn\{display:none\}/.test(phone), 'the summary replaces the header button on phones');
  assert.ok(/<nav id="tabs">[\s\S]*?<button class="plate-bar" id="plateBar" data-my-plate aria-haspopup="dialog" hidden>/.test(page), 'lives inside the blurred bar');
  assert.ok(!/\.plate-bar\{[^}]*backdrop-filter/.test(page), 'no blur nested inside the bar');
  assert.ok(/@media \(min-width:700px\)\{[\s\S]*?\.plate-bar\{display:none!important\}/.test(page), 'sidebar keeps its own button');
});

test('the bar stays legible without relying on Safari-unsupported fallbacks', () => {
  assert.ok(/--bar:rgba\(249,249,251,\.8\)/.test(page), 'fill stays at .8');
  assert.ok(/@media \(prefers-contrast:more\)\{[^\n]*nav\{/.test(page), 'contrast fallback');
  assert.ok(/@supports not \(\(-webkit-backdrop-filter:blur\(1px\)\) or \(backdrop-filter:blur\(1px\)\)\)\{[^\n]*nav\{/.test(page), 'opaque without blur support');
});

test('a cleared plate stays explained on phones until it has been read', () => {
  const body = between('function renderMyPlateBtn(', 'function paintMyPlate(');
  assert.ok(body.includes('!k && !mp.notice'), 'the summary stays reachable while a notice waits');
  assert.ok(/function hideSheet\(\) \{[\s\S]{0,240}\$\('mpBody'\) && mp\.notice/.test(page), 'closing the plate marks the notice read');
});

test('closing a sheet whose opener is gone still places focus', () => {
  const body = between('function hideSheet()', 'function selButton(');
  assert.strictEqual((body.match(/getClientRects\(\)\.length/g) || []).length, 2, 'panel and sheet paths');
  assert.ok(!body.includes("else if (S.layout === 'phone')"));
});

test('the summary never presents a partial total as complete', () => {
  const body = between('function renderMyPlateBtn(', 'function paintMyPlate(');
  assert.ok(body.includes('.missing'), 'checks for missing calories');
  assert.ok(body.includes('plateBar'));
});

test('the floating tab bar is centered and narrower than the screen', () => {
  const phone = between('@media not all and (min-width:700px){', '@media (min-width:700px){');
  assert.ok(/nav\{[^}]*width:min\(340px,calc\(100% - 32px\)\)/.test(phone));
  assert.ok(/nav\{[^}]*left:0;right:0;margin-inline:auto/.test(phone));
});

test('the summary stays on one line with a long total', () => {
  assert.ok(/\.plate-bar span\{white-space:nowrap\}/.test(page));
  assert.ok(/\.pb-sum\{[^}]*min-width:0;overflow:hidden;text-overflow:ellipsis/.test(page));
});

test('a Chef plate leads to its foods and to My Plate', () => {
  const body = between('function openPlateSheet(', 'function showSheet(');
  assert.ok(body.includes('data-chef-item='), 'food rows open their details');
  assert.ok(body.includes('algChips('), 'allergens show on the plate');
  assert.ok(body.includes('data-chef-add-all') && body.includes('Add all to My Plate'));
  assert.ok(body.includes('data-mp-status'), 'the result shows in the sheet');
  assert.ok(page.includes('function addChefPlate('));
  assert.ok(page.indexOf('t.dataset.chefItem') < page.indexOf("t.classList.contains('item')"), 'handled before the generic row');
});

test('a Chef plate row keeps role and name apart, and steps use the short station name', () => {
  const body = between('function openPlateSheet(', 'function showSheet(');
  assert.ok(body.includes('Menu.stationLabel(st.station)'));
  assert.ok(/\.nm \.role\{[^}]*margin-left/.test(page) || /\.role\{[^}]*margin-left/.test(page), 'role has its own space');
});
