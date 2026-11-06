// Accessibility check for the preview (tests/ui/preview.html), run by hand through Playwright evaluate:
// paste this file, then `await window.__a11y.run()`. Loads axe-core from cdnjs and reports serious/critical
// WCAG 2.1 A/AA violations for every tab and sheet. Not part of npm test (no browser in CI).
window.__a11y = {
  async load() {
    if (window.axe) return;
    await new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js';
      s.onload = ok; s.onerror = bad; document.head.appendChild(s);
    });
  },
  async scan(label) {
    const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] });
    return r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
      .map(v => ({ state: label, id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map(n => n.target.join(' ')) }));
  },
  async run() {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const click = sel => { const el = document.querySelector(sel); if (el) el.click(); return !!el; };
    const close = async () => { click('[data-close]'); await w(450); };
    await this.load();
    const out = [];
    const tab = async t => { click('[data-tab="' + t + '"]'); await w(500); };
    await close();
    for (const t of ['menu', 'picks', 'chef']) { await tab(t); out.push(...await this.scan('tab ' + t)); }
    await tab('menu');
    const meal = [...document.querySelectorAll('[data-meal]')].find(x => x.dataset.meal === 'Breakfast'); if (meal) { meal.click(); await w(500); }
    click('button.item'); await w(700); out.push(...await this.scan('food sheet')); await close();
    click('#allergenBtn'); await w(500); click('[data-alg="milk"]'); await w(200); click('[data-alg="peanuts"]'); await w(300);
    out.push(...await this.scan('filter sheet')); await close();
    out.push(...await this.scan('menu filtered'));
    click('#allergenBtn'); await w(400); click('[data-alg="milk"]'); await w(200); click('[data-alg="peanuts"]'); await w(200); await close();
    localStorage.removeItem('fa2:notice');
    for (const t of ['menu', 'picks', 'chef']) { await tab(t); click('header [data-help]'); await w(500); out.push(...await this.scan('help ' + t)); await close(); }
    click('#view .foot'); await w(500); out.push(...await this.scan('about')); await close();
    click('[data-hours]'); await w(500); out.push(...await this.scan('hours')); await close();
    // My Plate: empty, filled with a partial total, and both confirmations.
    await tab('menu');
    click('#myPlateBtn'); await w(500); out.push(...await this.scan('my plate empty')); await close();
    click('button.item'); await w(700); out.push(...await this.scan('food sheet with add')); click('[data-my-plate-add]'); await w(100); await close();
    out.push(...await this.scan('menu with floating bar and summary'));
    click('#plateBar'); await w(500); out.push(...await this.scan('my plate filled'));
    click('[data-my-plate-clear]'); await w(400); out.push(...await this.scan('clear confirmation')); click('[data-mp-yes]'); await w(250); await close();
    return out;
  },
};
