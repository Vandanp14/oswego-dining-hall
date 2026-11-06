// Browser checks for the final-review fixes; run in the preview page (tests/ui/preview.html) via Playwright evaluate.
// Each returns true when the behavior is right.
window.__checks = {
  // One meal across tabs: returns [] when right, otherwise what went wrong. Use the fixture's Lakeside hall.
  async sharedMeal() {
    const w = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s), bad = [];
    const on = () => (q('[data-meal].on') || {}).textContent;
    const pick = async m => { [...document.querySelectorAll('[data-meal]')].find(x => x.dataset.meal === m).click(); await w(60); };
    const tab = async t => { q('[data-tab="' + t + '"]').click(); await w(60); };
    q('[data-unit="1"]').click(); await w(60);
    await tab('menu'); await pick('Breakfast');
    for (const t of ['picks', 'chef', 'menu']) { await tab(t); if (on() !== 'Breakfast') bad.push(t + ' shows ' + on()); }
    await tab('picks'); await pick('Dinner'); await tab('menu');
    if (on() !== 'Dinner') bad.push('choice on Picks did not reach Menu: ' + on());
    await pick('Breakfast');
    q('[data-unit="2"]').click(); await w(80);
    const t = q('#toast');
    if (t.style.display !== 'block' || !t.textContent.includes('Showing')) bad.push('hall without the meal gave no explanation: ' + t.textContent);
    const menuMeal = on(); await tab('picks');
    if (on() !== menuMeal) bad.push('after hall switch Menu ' + menuMeal + ', Picks ' + on());
    q('[data-unit="1"]').click(); await w(80); await tab('menu');
    return bad;
  },
  // Menu station chips: jumping back to an earlier station scrolls there, and the last chip lights up when tapped.
  // Menu station chips: at the bottom already, tapping the last chip still lights it (no scroll event fires).
  async lastChipAtBottom() {
    const w = ms => new Promise(r => setTimeout(r, ms));
    scrollTo(0, document.documentElement.scrollHeight); await w(400);
    window.dispatchEvent(new Event('touchstart'));
    const chips = [...document.querySelectorAll('[data-jump]')];
    chips[chips.length - 1].click(); await w(400);
    return chips[chips.length - 1].classList.contains('on');
  },
  async stationJumps() {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const settle = async () => { let y; do { y = scrollY; await w(250); } while (y !== scrollY); };
    const chips = () => [...document.querySelectorAll('[data-jump]')];
    const on = () => chips().findIndex(c => c.classList.contains('on'));
    chips()[4].click(); await settle();
    const y4 = scrollY, fwd = on() === 4;
    chips()[1].click(); await settle();
    const back = fwd && scrollY < y4 && on() === 1;
    chips()[chips().length - 1].click(); await settle();
    return back && on() === chips().length - 1;
  },
  // Important 1: after the first paint, other meals load in the background, so switching shows no skeleton.
  async preloads() {
    await new Promise(r => setTimeout(r, 2000));
    document.querySelector('[data-meal="Dinner"]').click();
    return !document.querySelector('#view .skel');
  },
  // Important 4: the hall a phone picked is the one it opens on next time.
  async hallSticks() {
    if (!sessionStorage.getItem('hallStep')) {
      sessionStorage.setItem('hallStep', '1');
      document.querySelector('[data-unit="2"]').click();
      await new Promise(r => setTimeout(r, 300));
      location.reload();
      return 'reloading';
    }
    sessionStorage.removeItem('hallStep');
    await new Promise(r => setTimeout(r, 800));
    return document.querySelector('.seg .on').dataset.unit === '2';
  },
  // Important 2: returning to the app on a new service day reloads today instead of showing yesterday.
  async resumeRefreshes() {
    await new Promise(r => setTimeout(r, 800));
    const before = document.querySelector('#view .skel');
    document.dispatchEvent(new Event('visibilitychange'));
    const reloading = !before && !!document.querySelector('#view .skel'); // today's menu is being fetched
    await new Promise(r => setTimeout(r, 600));
    return reloading && !document.querySelector('#view .skel');
  },
};
