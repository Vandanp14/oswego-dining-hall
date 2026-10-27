// NetNutrition session client over an injected httpFn(req) -> {code, headers, body}.
// Order matters: start → selectUnit → selectMenu → (selectCourse) → label, on one cookie jar.

function createNnClient(httpFn) {
  const base = CONFIG.root + CONFIG.path;
  let jar = {};

  function absorbCookies_(headers) {
    const raw = headers && (headers['Set-Cookie'] || headers['set-cookie']);
    [].concat(raw || []).forEach(c => {
      const pair = String(c).split(';')[0];
      const i = pair.indexOf('=');
      if (i > 0) jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
    });
  }

  function cookieHeader_() { return Object.keys(jar).map(k => k + '=' + jar[k]).join('; '); }

  function request_(step, endpoint, payload) {
    const res = httpFn({
      method: payload ? 'post' : 'get',
      url: base + endpoint,
      payload: payload || null,
      headers: { Cookie: cookieHeader_(), Referer: base, 'X-Requested-With': 'XMLHttpRequest' },
    });
    absorbCookies_(res.headers);
    if (res.code !== 200 && !(step === 'start' && res.code === 302)) throw new Error('NN:' + step + ':http ' + res.code);
    return res;
  }

  function panels_(step, res) {
    let json;
    try { json = JSON.parse(res.body); } catch (e) { throw new Error('NN:' + step + ':bad json'); }
    if (!json || !json.success) throw new Error('NN:' + step + ':success false');
    const out = {};
    (json.panels || []).forEach(p => { out[p.id] = p.html || ''; });
    return out;
  }

  return {
    start() {
      jar = {};
      request_('start', '');
      const res = request_('start', '');
      if (res.code !== 200) throw new Error('NN:start:http ' + res.code);
      return res.body;
    },
    // The hall's weekly open/close table, as HTML.
    hours(unitOid) {
      return request_('hours', '/Unit/GetHoursOfOperationMarkup', { unitOid: String(unitOid) }).body;
    },
    selectUnit(unitOid) {
      const p = panels_('unit', request_('unit', '/Unit/SelectUnitFromUnitsList', { unitOid: String(unitOid) }));
      return { hallName: parseHallName(p.menuPanel), menus: parseMenuList(p.menuPanel) };
    },
    selectMenu(menuOid) {
      const p = panels_('menu', request_('menu', '/Menu/SelectMenu', { menuOid: String(menuOid) }));
      if (p.itemPanel) return { kind: 'items', items: parseItems(p.itemPanel) };
      if (p.coursesPanel) return { kind: 'courses', courses: parseCourses(p.coursesPanel) };
      return { kind: 'items', items: [] };
    },
    selectCourse(courseOid) {
      const p = panels_('course', request_('course', '/Menu/SelectCourse', { oid: String(courseOid) }));
      return p.itemPanel ? parseItems(p.itemPanel) : [];
    },
    label(itemOid) {
      const res = request_('label', '/NutritionDetail/ShowItemNutritionLabel', { detailOid: String(itemOid) });
      if (!res.body || res.body.indexOf('nutritionLabel') === -1) throw new Error('NN:label:empty body for ' + itemOid);
      return res.body;
    },
  };
}
