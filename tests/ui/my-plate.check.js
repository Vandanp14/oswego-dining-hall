// Browser checks for My Plate, run by hand in tests/ui/preview.html through browser evaluate:
// paste this file, then `await window.__myPlateCheck.run()`. Returns a list of failures; [] means every scenario passed.
// Uses native DOM interaction and the preview's mocked backend. Not part of npm test (no browser in CI).
window.__myPlateCheck = (function () {
  const KEY = 'fa2:my-plate:v1';
  const REAL_NOW = Date.now;
  const NEXT_DAY = Date.parse('2026-10-23T12:00:00-04:00');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const q = s => document.querySelector(s);
  const qa = s => [...document.querySelectorAll(s)];
  let failures = [];
  const ok = (cond, name) => { if (!cond) failures.push(name); };
  const eq = (a, b, name) => { if (JSON.stringify(a) !== JSON.stringify(b)) failures.push(name + ': got ' + JSON.stringify(a) + ', wanted ' + JSON.stringify(b)); };

  const stored = () => { const s = sessionStorage.getItem(KEY); return s ? JSON.parse(s) : null; };
  const sheetOpen = () => { const s = q('#sheet'); return !s.hidden && s.classList.contains('open') && !s.classList.contains('empty'); };
  const dialogUp = () => q('#dlg').classList.contains('open');
  const closeSheet = async () => { if (sheetOpen()) { q('[data-close]').click(); await wait(420); } };
  const plateBtn = () => qa('[data-my-plate]').find(b => b.offsetParent !== null) || q('[data-my-plate]');
  const badge = () => q('#myPlateBtn').getAttribute('aria-label');
  const answer = async yes => { await wait(360); q(yes ? '[data-mp-yes]' : '[data-mp-no]').click(); await wait(30); };

  async function goMeal(unit, meal) {
    await closeSheet();
    q('[data-tab="menu"]').click(); await wait(30);
    q('[data-unit="' + unit + '"]').click(); await wait(30);
    const chip = qa('[data-meal]').find(c => c.dataset.meal === meal);
    if (chip) chip.click();
    await wait(60);
  }
  function search(text) {
    const box = q('#q');
    box.value = text;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function card(name, station) {
    return qa('button.item').find(b => b.querySelector('.nm').textContent.includes(name) && (!station || b.closest('section').querySelector('.sth').textContent.includes(station)));
  }
  async function openFood(name, station) {
    search(name); await wait(30);
    const b = card(name, station);
    if (!b) throw new Error('no menu card for ' + name);
    b.click(); await wait(420);
  }
  function setServings(v) { q('#mpServings').value = String(v); }
  const addBtn = () => q('[data-my-plate-add]');
  async function addFood(name, servings, station) {
    await openFood(name, station);
    setServings(servings);
    addBtn().click(); await wait(30);
  }
  async function openPlate() { await closeSheet(); const b = plateBtn(); b.focus(); b.click(); await wait(420); }
  const totalsText = () => qa('#mpTotals [data-total]').reduce((o, r) => { o[r.dataset.total] = r.textContent.replace(/\s+/g, ' ').trim(); return o; }, {});
  async function clearPlate() {
    await openPlate();
    const c = q('[data-my-plate-clear]');
    if (c) { c.click(); await answer(true); }
    await closeSheet();
  }
  async function setFilter(id, on) {
    await closeSheet();
    q('#allergenBtn').click(); await wait(420);
    const b = q('[data-alg="' + id + '"]');
    if ((b.getAttribute('aria-checked') === 'true') !== on) b.click();
    await wait(30);
    await closeSheet();
  }
  async function resumeAt(ms) {
    Date.now = () => ms;
    document.dispatchEvent(new Event('visibilitychange'));
    await wait(350);
  }
  async function back() { Date.now = REAL_NOW; document.dispatchEvent(new Event('visibilitychange')); await wait(350); }

  const scenarios = {
    async totalsAndBadge() {
      eq(badge(), 'My Plate, 0 foods', 'empty badge');
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Chicken', 1, 'Grill');
      ok(sheetOpen() && q('#sheetTitle').textContent.includes('Plate Test Chicken'), 'food sheet stays open after adding');
      ok(q('[data-mp-status]').textContent.includes('Plate Test Chicken'), 'visible add result');
      await addFood('Plate Test Chicken', 1, 'Grill');
      await addFood('Plate Test Rice', 0.5);
      eq(badge(), 'My Plate, 2 foods', 'badge counts unique foods');
      await openPlate();
      const t = totalsText();
      ok(t.caloriesKcal.includes('450 kcal'), 'calories ' + t.caloriesKcal);
      ok(t.proteinG.includes('61 g'), 'protein ' + t.proteinG);
      ok(t.totalCarbsG.includes('19 g'), 'carbs ' + t.totalCarbsG);
      ok(t.fiberG.includes('3 g'), 'fiber ' + t.fiberG);
      ok(t.netCarbsG.includes('16 g'), 'net carbs ' + t.netCarbsG);
      ok(t.fatG.includes('16 g'), 'fat ' + t.fatG);
      ok(q('#sheetSub').textContent.includes('Lakeside') && q('#sheetSub').textContent.includes('Breakfast'), 'plate names hall and meal');
      const sel = qa('[data-my-plate-servings]')[0];
      sel.focus(); sel.value = '3';
      sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(30);
      ok(document.activeElement === sel, 'serving select keeps focus and node');
      ok(totalsText().caloriesKcal.includes('650 kcal'), 'totals follow the serving change');
      eq(stored().items[0].servings, 3, 'serving change saved');
      await clearPlate();
    },
    async keepsAcrossBrowsing() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Chicken', 1, 'Grill');
      const before = stored();
      await goMeal('2', 'Lunch');
      q('[data-tab="picks"]').click(); await wait(30);
      q('[data-tab="chef"]').click(); await wait(30);
      q('[data-tab="menu"]').click(); await wait(30);
      await openPlate();
      eq(stored(), before, 'browsing leaves the saved plate alone');
      ok(q('#sheetSub').textContent.includes('Breakfast'), 'plate keeps its original meal while browsing elsewhere');
      await clearPlate();
    },
    async crossScope() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Chicken', 1, 'Grill');
      const before = stored();
      await goMeal('2', 'Lunch');
      await addFood('Plate Cross Soup', 1);
      ok(dialogUp(), 'cross-meal add asks first');
      eq(stored(), before, 'nothing changes while asking');
      await answer(false);
      eq(stored(), before, 'Keep current plate leaves it exactly');
      ok(document.activeElement === addBtn(), 'cancel returns focus to Add');
      addBtn().click(); await wait(30);
      await answer(true);
      eq(stored().scope, '2026-10-22|2|Lunch', 'Replace plate replaces');
      eq(stored().items.length, 1, 'replaced once');
      await clearPlate();
    },
    async clearAndFinalRemove() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Chicken', 1, 'Grill');
      await openPlate();
      const before = stored();
      q('[data-my-plate-clear]').click(); await wait(30);
      ok(dialogUp(), 'clear asks first');
      await answer(false);
      eq(stored(), before, 'cancelled clear keeps the plate');
      q('[data-my-plate-remove]').click(); await wait(30);
      ok(!dialogUp(), 'removing the final item does not ask');
      ok(q('#mpEmpty') && document.activeElement === q('#mpEmpty'), 'final remove focuses the empty heading');
      ok(q('#mpBody').textContent.includes('Add foods from the menu to see your meal totals.'), 'empty copy');
      eq(stored(), null, 'nothing saved after the last item');
      await closeSheet();
    },
    async removeFocus() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Chicken', 1, 'Grill');
      await addFood('Plate Test Rice', 1);
      await addFood('Plate Test Zero', 1);
      await openPlate();
      const ids = () => qa('[data-my-plate-remove]').map(b => b.dataset.myPlateRemove);
      const [a, b, c] = ids();
      qa('[data-my-plate-remove]')[1].click(); await wait(30);
      eq(document.activeElement.dataset.myPlateRemove, c, 'middle remove focuses the next row');
      await wait(350);
      qa('[data-my-plate-remove]')[1].click(); await wait(30);
      eq(document.activeElement.dataset.myPlateRemove, a, 'last remove focuses the previous row');
      eq(ids(), [a], 'one left');
      void b;
      await clearPlate();
    },
    async hiddenItem() {
      await setFilter('milk', true);
      await goMeal('1', 'Breakfast');
      search('Plate Test Milk'); await wait(30);
      ok(!card('Plate Test Milk'), 'filter hides the milk item');
      q('[data-showhidden]').click(); await wait(30);
      await openFood('Plate Test Milk');
      setServings(2.5);
      addBtn().click(); await wait(30);
      ok(dialogUp() && q('#dlgTitle').textContent === 'Add hidden item?', 'hidden item asks');
      addBtn().click(); await wait(30);
      await answer(false);
      eq(stored(), null, 'cancel adds nothing');
      eq(q('#mpServings').value, '2.5', 'cancel keeps the chosen quantity');
      ok(document.activeElement === addBtn(), 'cancel keeps focus');
      eq(qa('#dlg.open').length, 0, 'double tap did not leave a second dialog');
      addBtn().click(); addBtn().click(); await wait(30);
      await answer(true);
      await wait(380);
      ok(!dialogUp(), 'no second chain from a double tap');
      eq(stored().items.map(i => i.servings), [2.5], 'double tap commits once');
      await openPlate();
      ok(q('#mpBody').textContent.includes('Some plate items are hidden by your current filters.'), 'conflict warning');
      ok(q('#mpBody').textContent.includes('Hidden by filter'), 'row is marked');
      await closeSheet();
      await setFilter('milk', false);
      await openPlate();
      ok(!q('#mpBody').textContent.includes('Some plate items are hidden'), 'warning clears with the filter');
      eq(stored().items.length, 1, 'filter changes never remove entries');
      await clearPlate();
    },
    async hiddenThenScopeCancel() {
      await goMeal('2', 'Lunch');
      await addFood('Plate Cross Soup', 1);
      const before = stored();
      await setFilter('milk', true);
      await goMeal('1', 'Breakfast');
      search('Plate Test Milk'); await wait(30);
      q('[data-showhidden]').click(); await wait(30);
      await openFood('Plate Test Milk');
      addBtn().click(); await wait(30);
      await answer(true);
      await wait(30);
      ok(dialogUp() && q('#dlgTitle').textContent.includes('Replace'), 'scope question follows the filter question');
      await answer(false);
      eq(stored(), before, 'accepting hidden then keeping the plate changes nothing');
      await closeSheet();
      await setFilter('milk', false);
      await clearPlate();
    },
    async missingAndDuplicate() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Chicken', 1, 'Grill');
      await addFood('Plate Test Chicken', 1, 'Deli');
      await addFood('Plate Test NoData', 1);
      await addFood('Plate Test Zero', 1);
      await openPlate();
      const t = totalsText();
      ok(t.proteinG.includes('60 g') && t.proteinG.includes('Partial — 1 item missing protein'), 'partial protein ' + t.proteinG);
      eq(stored().items[0].station, 'Grill', 'same id from another station keeps the first snapshot');
      eq(stored().items[0].servings, 2, 'same id merges');
      ok(q('#mpBody').textContent.includes('Nutrition missing'), 'existing status label');
      await clearPlate();
      await addFood('Plate Test NoData', 1);
      await openPlate();
      ok(totalsText().proteinG.includes('Not available'), 'all missing reads Not available');
      await clearPlate();
    },
    async hostileText() {
      await goMeal('1', 'Breakfast');
      await addFood('Hostile', 1);
      await openPlate();
      ok(!window.__pwn, 'hostile name did not run');
      ok(q('#mpBody').textContent.includes('<img src=x onerror=window.__pwn=1>'), 'hostile name shows as text');
      eq(qa('#mpBody img').length, 0, 'hostile name adds no element');
      await clearPlate();
    },
    async cap() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Rice', 5);
      await addFood('Plate Test Rice', 1);
      eq(stored().items[0].servings, 5, 'cap at 5');
      ok(q('[data-mp-status]').textContent.includes('5 servings'), 'cap is announced');
      await clearPlate();
    },
    async refreshRestores() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Rice', 1.5);
      await openPlate();
      const html = q('#mpBody').textContent;
      await closeSheet();
      // A fresh session reading the same key is what a reload does.
      const again = MyPlate.createSession({ storage: sessionStorage, serviceDate: Net.serviceDateNY }).read(Date.now());
      eq(again.plate.items[0].servings, 1.5, 'plate is restorable');
      ok(html.includes('Plate Test Rice'), 'row shown');
      await clearPlate();
    },
    async sourceRemoved() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Rice', 1);
      await addFood('Plate Test Zero', 1);
      await openPlate();
      ok(!q('#mpBody').textContent.includes('No longer listed'), 'no flag before a newer menu');
      await closeSheet();
      // Refresh the day: same meal, newer capture, one food gone.
      const raw = __R.day.meals['1|Breakfast'], keys = __R.day.keys, saved = JSON.stringify(raw);
      const shortId = keys.itemOid || 'itemOid', zero = stored().items[1].itemOid;
      raw.all = raw.all.filter(x => String(x[shortId]) !== zero);
      raw.coverage.updatedAt = raw.coverage.updatedAt + 60000;
      localStorage.removeItem('fa2:day:2026-10-22');
      document.dispatchEvent(new Event('visibilitychange')); await wait(400);
      await openPlate();
      ok(q('#mpBody').textContent.includes('No longer listed in the refreshed menu'), 'removed source is flagged');
      eq(stored().items.length, 2, 'flagged row is kept');
      ok(totalsText().caloriesKcal.includes('100 kcal'), 'flagged row still counts');
      await closeSheet();
      __R.day.meals['1|Breakfast'] = JSON.parse(saved);
      localStorage.removeItem('fa2:day:2026-10-22');
      document.dispatchEvent(new Event('visibilitychange')); await wait(400);
      await clearPlate();
    },
    async doubleAddNoDialog() {
      await goMeal('1', 'Breakfast');
      await openFood('Plate Test Rice');
      setServings(1);
      addBtn().click(); addBtn().click(); await wait(30);
      eq(stored().items[0].servings, 1, 'a double tap adds once when no question opens');
      await wait(450);
      addBtn().click(); await wait(30);
      eq(stored().items[0].servings, 2, 'a deliberate later tap still adds');
      await clearPlate();
    },
    async doubleRemove() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Chicken', 1, 'Grill');
      await addFood('Plate Test Rice', 1);
      await addFood('Plate Test Zero', 1);
      await openPlate();
      qa('[data-my-plate-remove]')[0].click();
      qa('[data-my-plate-remove]')[0].click(); await wait(30);
      eq(stored().items.length, 2, 'a double tap on Remove takes one food');
      await clearPlate();
    },
    async expiryMessageSeen() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Rice', 1);
      await closeSheet();
      await wait(100);
      await resumeAt(NEXT_DAY);
      const t = q('#toast');
      ok(t.style.display === 'block' && t.textContent.includes('3 a.m.'), 'expiry with no sheet open shows the toast');
      await back();
    },
    async printLabels() {
      const m = MyPlate.exportModel(MyPlate.add(null, MyPlate.snapshot({ itemOid: '1', itemName: 'B', beefStatus: 'beef', nutritionStatus: 'missing' }, 1, 0), { scope: '2026-10-22|1|Lunch', hallName: 'L', createdServiceDate: '2026-10-22' }).plate, {});
      ok(m.rows[0].flags.includes('Beef') && m.rows[0].flags.includes('Nutrition missing'), 'status labels reach the printout');
    },
    async storageDenied() {
      await goMeal('1', 'Breakfast');
      const realSet = Storage.prototype.setItem, realRemove = Storage.prototype.removeItem;
      Storage.prototype.setItem = function (k, v) { if (k === KEY) throw new Error('denied'); return realSet.call(this, k, v); };
      Storage.prototype.removeItem = function (k) { if (k === KEY) throw new Error('denied'); return realRemove.call(this, k); };
      try {
        await addFood('Plate Test Rice', 1);
        await openPlate();
        ok(q('#mpBody').textContent.includes('Your plate works, but may be lost when you refresh.'), 'storage message');
        ok(totalsText().caloriesKcal.includes('100 kcal'), 'still calculates');
        q('[data-my-plate-remove]').click(); await wait(30);
        ok(q('#mpEmpty'), 'still removes');
        ok(!q('#mpBody').textContent.includes('Your plate works'), 'no storage warning on an empty plate');
        await closeSheet();
      } finally { Storage.prototype.setItem = realSet; Storage.prototype.removeItem = realRemove; }
    },
    async expiry() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Rice', 1);
      await closeSheet();
      await resumeAt(NEXT_DAY);
      eq(badge(), 'My Plate, 0 foods', 'resume after 3 a.m. clears the plate');
      if (!matchMedia('(min-width:700px)').matches) ok(!q('#plateBar').hidden && q('#plateBar').textContent.includes('cleared'), 'phones can still reach the explanation');
      await openPlate();
      ok(q('#mpBody').textContent.includes('3 a.m.'), 'clearing is explained');
      await closeSheet();
      ok(q('#plateBar').hidden, 'the note is gone once read');
      await back();
      eq(stored(), null, 'expired plate stays gone');
    },
    async confirmAcrossRollover() {
      await setFilter('milk', true);
      await goMeal('1', 'Breakfast');
      search('Plate Test Milk'); await wait(30);
      q('[data-showhidden]').click(); await wait(30);
      await openFood('Plate Test Milk');
      addBtn().click(); await wait(30);
      ok(dialogUp(), 'asks before rollover');
      Date.now = () => NEXT_DAY;
      await answer(true);
      await wait(30);
      ok(dialogUp() && q('#dlgTitle').textContent === 'Add hidden item?', 'rollover restarts the add with fresh confirmations');
      eq(stored(), null, 'old confirmation committed nothing');
      await answer(true);
      await wait(380);
      eq(stored().createdServiceDate, '2026-10-23', 'restarted add uses the current creation day');
      Date.now = REAL_NOW;
      await closeSheet();
      await clearPlate();
      await setFilter('milk', false);
    },
    async printing() {
      await goMeal('1', 'Breakfast');
      await openPlate();
      ok(q('[data-my-plate-print]').disabled, 'empty plate cannot export');
      await addFood('Plate Test Chicken', 1, 'Grill');
      await addFood('Hostile', 2);
      await addFood('Plate Test NoData', 1);
      await goMeal('2', 'Lunch');
      await openPlate();
      const realPrint = window.print, realRun = google.script.run, realFetch = window.fetch;
      const calls = [];
      const wrap = o => new Proxy(o, { get(t, k) { const v = t[k]; if (typeof k === 'string' && k.startsWith('api')) calls.push(k); if (typeof v !== 'function') return v; return (...a) => { const r = v.apply(t, a); return r && typeof r === 'object' ? wrap(r) : r; }; } });
      google.script.run = wrap(realRun);
      window.fetch = (...a) => { calls.push('fetch'); return realFetch(...a); };
      let printed = 0, during = null;
      window.print = () => {
        printed++;
        const r = q('#myPlatePrint');
        during = { cls: document.documentElement.classList.contains('mp-printing'), text: r.textContent, imgs: r.querySelectorAll('img,script,a[href^="javascript"]').length };
      };
      try {
        const before = stored(), mem = q('#mpBody').textContent, keysBefore = Object.keys(localStorage).sort();
        q('[data-my-plate-print]').click(); await wait(30);
        eq(printed, 1, 'one print call');
        ok(during && during.cls, 'print mode set before print');
        ok(during.text.includes('Lakeside') && during.text.includes('Breakfast'), 'export uses the plate scope, not the page being browsed');
        ok(during.text.includes('<img src=x onerror=window.__pwn=1>'), 'hostile name prints as text');
        eq(during.imgs, 0, 'hostile name makes no nodes');
        ok(!window.__pwn, 'hostile name did not run');
        ok(during.text.includes('Partial — 1 item missing protein'), 'partial labels print');
        ok(during.text.includes('Estimated from the dining hall') && during.text.includes('Not an FDA label value') && during.text.includes('cross-contact is possible') && during.text.includes('3 a.m. Eastern'), 'statements print');
        ok(during.text.includes('https://netnutrition.cbord.com/nn-prod/oswego'), 'source prints');
        ok(/E[SD]T/.test(during.text), 'timestamp is Eastern');
        ok(during.text.includes('× 2'), 'multiplier prints');
        window.dispatchEvent(new Event('afterprint')); await wait(30);
        ok(!document.documentElement.classList.contains('mp-printing'), 'afterprint clears print mode');
        eq(q('#myPlatePrint').textContent, '', 'afterprint clears the region');
        eq(stored(), before, 'cancel keeps the plate');
        eq(q('#mpBody').textContent, mem, 'plate view unchanged');
        ok(!q('[data-mp-status]').textContent.toLowerCase().includes('saved'), 'never claims a save');
        eq(Object.keys(localStorage).sort(), keysBefore, 'no PDF or plate in long-lived storage');
        eq(calls.filter(c => c !== 'apiStatus'), [], 'no transport calls from export');
        // Plate edits make no application calls either.
        const sel = qa('[data-my-plate-servings]')[0]; sel.value = '4'; sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(30);
        eq(calls.filter(c => c !== 'apiStatus'), [], 'no transport calls from a serving change');
        window.print = () => { throw new Error('blocked'); };
        q('[data-my-plate-print]').click(); await wait(30);
        ok(q('[data-mp-status]').textContent.includes('Printing'), 'throwing print explains itself');
        ok(!document.documentElement.classList.contains('mp-printing'), 'throwing print cleans up');
        eq(q('#myPlatePrint').textContent, '', 'throwing print clears the region');
        ok(stored().items.length === 3, 'throwing print keeps the plate');
        window.print = undefined;
        q('[data-my-plate-print]').click(); await wait(30);
        ok(q('[data-mp-status]').textContent.includes('Printing'), 'no print method explains itself');
        ok(stored().items.length === 3, 'no print method keeps the plate');
      } finally { window.print = realPrint; google.script.run = realRun; window.fetch = realFetch; }
      await clearPlate();
    },
    async plateSummary() {
      const bar = q('#plateBar'), phone = !matchMedia('(min-width:700px)').matches;
      await goMeal('1', 'Breakfast');
      ok(bar.hidden, 'no summary with an empty plate');
      await addFood('Plate Test Chicken', 1, 'Grill');
      await addFood('Plate Test Rice', 1);
      await closeSheet();
      ok(!bar.hidden, 'summary appears with food');
      ok(bar.textContent.includes('2 foods') && bar.textContent.includes('300 kcal'), 'summary numbers: ' + bar.textContent);
      if (phone) {
        ok(bar.offsetParent !== null, 'visible on phones');
        ok(getComputedStyle(q('#myPlateBtn')).display === 'none', 'header button hidden on phones');
        const box = bar.getBoundingClientRect();
        ok(box.height >= 44, 'summary tap target');
        for (const t of ['picks', 'chef', 'menu']) { q('[data-tab="' + t + '"]').click(); await wait(30); ok(bar.offsetParent !== null, 'stays visible on ' + t); }
      } else ok(bar.offsetParent === null, 'sidebar keeps its own button');
      await addFood('Plate Test NoData', 1);
      await closeSheet();
      ok(!bar.textContent.includes('kcal'), 'partial calories are not shown as a total: ' + bar.textContent);
      await openPlate();
      for (const b of qa('[data-my-plate-remove]')) { qa('[data-my-plate-remove]')[0].click(); await wait(340); }
      await closeSheet();
      ok(bar.hidden, 'summary goes with the last food');
      if (phone) ok(document.activeElement.closest('#tabs'), 'focus lands in the tab bar when the opener is gone');
    },
    async chefPlate() {
      await goMeal('1', 'Breakfast');
      q('[data-tab="chef"]').click(); await wait(60);
      q('[data-plate="0"]').click(); await wait(420);
      const rows = qa('[data-chef-item]');
      ok(rows.length >= 2, 'plate rows are tappable: ' + rows.length);
      const count = rows.length, first = rows[0].querySelector('.nm').textContent;
      const addBtnChef = () => q('[data-chef-add-all]');
      addBtnChef().click(); addBtnChef().click(); await wait(30);
      const saved = stored();
      ok(saved && saved.items.length === count, 'adds every food once on a double tap: ' + (saved && saved.items.length));
      ok(saved && saved.items[0].servings === 2, 'keeps the servings the Chef chose');
      ok(q('[data-mp-status]').textContent.includes('My Plate'), 'says it worked');
      await wait(450);
      await closeSheet();
      q('[data-tab="menu"]').click(); await wait(30);
      await goMeal('2', 'Lunch');
      await clearPlate();
      await addFood('Plate Cross Soup', 1);
      await closeSheet();
      await goMeal('1', 'Breakfast');
      const before = stored();
      q('[data-tab="chef"]').click(); await wait(60);
      q('[data-plate="0"]').click(); await wait(420);
      addBtnChef().click(); await wait(30);
      ok(dialogUp() && q('#dlgTitle').textContent.includes('Replace'), 'asks before replacing a different meal');
      await answer(false);
      eq(stored(), before, 'keeping the plate changes nothing');
      q('[data-chef-item]').click(); await wait(420);
      ok(q('#mpServings') && q('#sheetTitle').textContent.length > 0, 'a row opens the food sheet: ' + first);
      await closeSheet();
      q('[data-tab="menu"]').click(); await wait(30);
      await clearPlate();
    },
    async escapeAndBack() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Rice', 1);
      await closeSheet();
      const opener = plateBtn();
      opener.focus();
      opener.click(); await wait(420);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(420);
      ok(!sheetOpen(), 'Escape closes My Plate');
      ok(document.activeElement === opener, 'focus returns to the opener');
      await clearPlate();
    },
  };

  return {
    scenarios,
    // Breakpoint crossing: call prepare, resize the viewport across 1100 px, then call verify.
    async breakpointPrepare() {
      await goMeal('1', 'Breakfast');
      await addFood('Plate Test Rice', 1);
      await openPlate();
      const s = q('[data-my-plate-servings]');
      s.value = '3'; s.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(30);
    },
    async breakpointVerify() {
      await wait(450);
      const v = q('[data-my-plate-servings]').value;
      await clearPlate();
      return v;
    },
    async foodSelectPrepare() {
      await goMeal('1', 'Breakfast');
      await openFood('Plate Test Rice');
      setServings(2.5);
    },
    async foodSelectVerify() { await wait(450); const v = q('#mpServings').value; await closeSheet(); return v; },
    async run(only) {
      failures = [];
      sessionStorage.removeItem(KEY);
      await wait(300);
      if (dialogUp()) { const b = q('[data-notice-ok]'); if (b) b.click(); await wait(250); }
      if (sheetOpen() && q('[data-notice-ok]')) { q('[data-notice-ok]').click(); await wait(420); }
      for (const name of Object.keys(scenarios)) {
        if (only && !only.includes(name)) continue;
        const start = failures.length;
        try { await scenarios[name](); } catch (e) { failures.push('threw: ' + (e && e.message)); }
        Date.now = REAL_NOW;
        for (let i = start; i < failures.length; i++) failures[i] = name + ': ' + failures[i];
      }
      return failures;
    },
  };
})();
