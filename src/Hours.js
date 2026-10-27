// Dining hall hours from NetNutrition. Pure: no Apps Script globals.
// Times are minutes after midnight; weekdays are 0 (Sunday) to 6. A close past midnight runs over 1440.

const WEEKDAYS_ = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_RE_ = 'sunday|monday|tuesday|wednesday|thursday|friday|saturday';

function clockMinutes_(text) {
  const m = /(\d{1,2}):(\d{2})\s*([ap])\.?m/i.exec(String(text || ''));
  if (!m) return null;
  return (Number(m[1]) % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0)) * 60 + Number(m[2]);
}

function dayRange_(from, to) {
  const a = WEEKDAYS_.indexOf(from.toLowerCase());
  const b = to ? WEEKDAYS_.indexOf(to.toLowerCase()) : a;
  const out = [];
  for (let d = a; ; d = (d + 1) % 7) { out.push(d); if (d === b) return out; }
}

// "Dinner (Monday - Thursday 4:30 pm - 7:30 pm, Friday - Sunday 4:30 pm - 7:00 pm)" -> one row per day range.
function parseMealLine_(line) {
  const text = htmlToText(line);
  const name = /^([^(]+)\(/.exec(text);
  if (!name) return [];
  const out = [];
  const re = new RegExp('(' + DAY_RE_ + ')(?:\\s*-\\s*(' + DAY_RE_ + '))?\\s+(\\d{1,2}:\\d{2}\\s*[ap]\\.?m)\\s*-\\s*(\\d{1,2}:\\d{2}\\s*[ap]\\.?m)', 'gi');
  let m;
  while ((m = re.exec(text))) {
    const open = clockMinutes_(m[3]);
    let close = clockMinutes_(m[4]);
    if (close <= open) close += 1440;
    out.push({ name: name[1].trim(), days: dayRange_(m[1], m[2]), open, close });
  }
  return out;
}

// The hours cards on the NetNutrition home page: {"Cooper Dining Center": [{name, days, open, close}]}.
function parseMealHours(html) {
  const out = {};
  const re = /<h5[^>]*card-header[^>]*>([\s\S]*?)<\/h5>\s*<ul>([\s\S]*?)<\/ul>/g;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const rows = [];
    (m[2].match(/<li>[\s\S]*?<\/li>/g) || []).forEach(li => parseMealLine_(li).forEach(r => rows.push(r)));
    if (rows.length) out[htmlToText(m[1])] = rows;
  }
  return out;
}

// The hall's "hours of operation" table: {"0": [[open, close], ...]} by weekday, sorted.
function parseOpenWindows(html) {
  const out = {};
  const re = new RegExp('<td>\\s*(' + DAY_RE_ + ')\\s*</td>\\s*<td>([^<]*)</td>\\s*<td>([^<]*)</td>', 'gi');
  let m;
  while ((m = re.exec(String(html || '')))) {
    const open = clockMinutes_(m[2]);
    let close = clockMinutes_(m[3]);
    if (open === null || close === null) continue;
    if (close <= open) close += 1440;
    const d = String(WEEKDAYS_.indexOf(m[1].toLowerCase()));
    (out[d] = out[d] || []).push([open, close]);
  }
  Object.keys(out).forEach(d => out[d].sort((a, b) => a[0] - b[0]));
  return out;
}

// Open windows implied by the meal rows, overlapping or touching meals merged.
function windowsFromMeals_(meals) {
  const out = {};
  meals.forEach(r => r.days.forEach(d => { (out[d] = out[d] || []).push([r.open, r.close]); }));
  Object.keys(out).forEach(d => {
    const merged = [];
    out[d].sort((a, b) => a[0] - b[0]).forEach(w => {
      const last = merged[merged.length - 1];
      if (last && w[0] <= last[1]) last[1] = Math.max(last[1], w[1]); else merged.push(w.slice());
    });
    out[d] = merged;
  });
  return out;
}

// NetNutrition names halls "... Dining Center" on the home page and "... Dining Hall" in the unit list.
function hallKey_(name) { return String(name || '').split(' ')[0].toLowerCase(); }

function fallbackHalls_() {
  const halls = {};
  CONFIG.units.forEach(u => {
    const meals = [];
    (CONFIG.hoursFallback[u.unitOid] || []).forEach(line => parseMealLine_(line).forEach(r => meals.push(r)));
    halls[u.unitOid] = { meals, open: windowsFromMeals_(meals) };
  });
  return halls;
}

// Live hours from the home page plus each hall's table. A failed table falls back to the meal rows;
// an empty page keeps the last good copy. Returns whether anything was stored.
// home is the already-fetched home page, when the caller has one.
function refreshHours_(store, client, nowMs, home) {
  store.setProp('HOURS_TRIED', nowMs);
  const cards = parseMealHours(home === undefined ? client.start() : home);
  const halls = {};
  CONFIG.units.forEach(u => {
    const name = Object.keys(cards).find(k => hallKey_(k) === hallKey_(u.hallName));
    if (!name) return;
    let open = null;
    try { open = parseOpenWindows(client.hours(u.unitOid)); } catch (e) { console.log('hours table skipped for ' + u.unitOid + ': ' + e.message); }
    halls[u.unitOid] = { meals: cards[name], open: open || windowsFromMeals_(cards[name]) };
  });
  if (!Object.keys(halls).length) return false;
  store.setProp('HOURS_JSON', JSON.stringify({ fetchedAt: nowMs, halls }));
  return true;
}

// Stored live hours, halls the page left out filled from the hardcoded semester table.
function hoursFor_(store) {
  let live = null;
  try { live = JSON.parse(store.getProp('HOURS_JSON') || 'null'); } catch (e) { live = null; }
  const halls = fallbackHalls_();
  if (!live || !live.halls) return { source: 'fallback', fetchedAt: null, halls };
  Object.keys(live.halls).forEach(u => { halls[u] = live.halls[u]; });
  return { source: 'live', fetchedAt: live.fetchedAt, halls };
}

// Stale copies refresh at most every 30 min, so a NetNutrition outage doesn't cost fetches every worker run.
function hoursStale_(store, nowMs, maxAgeMs) {
  const tried = store.getProp('HOURS_TRIED');
  if (tried !== null && nowMs - Number(tried) < 30 * 60 * 1000) return false;
  const h = hoursFor_(store);
  return h.source !== 'live' || !(nowMs - Number(h.fetchedAt) < maxAgeMs);
}

// {mealName: close} for one hall on the weekday of an ISO date.
function mealEndsFor_(hours, unitOid, iso) {
  const out = {};
  const hall = hours && hours.halls && hours.halls[unitOid];
  if (!hall) return out;
  const wd = new Date(iso + 'T12:00:00Z').getUTCDay();
  hall.meals.forEach(r => { if (r.days.indexOf(wd) !== -1) out[r.name] = r.close; });
  return out;
}

// ---- Live Open/Closed badges: dining staff flip these when a hall closes for an incident ----

// {unitOid: 'open' | 'closed'} from the unit list on the home page.
function parseBadges(html) {
  const out = {};
  const re = /<a class='([^']*badge[^']*)'[^>]*openHoursInModal\((\d+)\)[^>]*>([^<]*)<\/a>/g;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const text = m[3].trim().toLowerCase();
    out[m[2]] = text === 'open' || (!text && /badge-success/.test(m[1])) ? 'open' : 'closed';
  }
  return out;
}

const BADGE_EVERY_MS_ = 4 * 60 * 1000;

// One home page fetch per worker run at most every 4 min: badges every time, hours when stale.
function liveTick_(store, client, nowMs) {
  const last = statusPayload_(store);
  if (last && nowMs - last.at < BADGE_EVERY_MS_) return { badges: false, hours: false };
  const home = client.start();
  const units = parseBadges(home);
  const badges = Object.keys(units).length > 0;
  if (badges) store.setProp('BADGES_JSON', JSON.stringify({ at: nowMs, units }));
  let hours = false;
  if (hoursStale_(store, nowMs, CONFIG.hoursMaxAgeMs)) hours = refreshHours_(store, client, nowMs, home);
  return { badges, hours };
}

// Last badge read for the page, or null before the first one.
function statusPayload_(store) {
  try { return JSON.parse(store.getProp('BADGES_JSON') || 'null'); } catch (e) { return null; }
}
