// Today's precomputed view (all halls, all meals) so the page can open with its data inlined.
// Rebuilt by the worker when meals finish or Chef plates change; stored chunked in the Snapshot sheet.

const SNAPSHOT_CHUNK_ = 45000;

// Read-through wrapper so building every meal loads each sheet once.
function memoStore_(store) {
  const memo = {};
  return Object.assign({}, store, { load(name) { if (!memo[name]) memo[name] = store.load(name); return JSON.parse(JSON.stringify(memo[name])); } });
}

// Merges pick rank/score/reasons into the full item list so items are sent once.
function compactMeal_(meal) {
  const ranks = {};
  meal.picks.forEach(p => { ranks[p.itemOid] = p; });
  const all = meal.all.map(it => {
    const p = ranks[it.itemOid];
    return p ? Object.assign({}, it, { rank: p.rank, score: p.score, reasons: p.reasons }) : it;
  });
  return { menuDate: meal.menuDate, unitOid: meal.unitOid, mealName: meal.mealName, all, chef: meal.chef, coverage: meal.coverage };
}

function buildSnapshot_(store, now) {
  const s = memoStore_(store);
  const boot = apiBootstrapImpl_(s, now);
  const meals = {};
  s.load('Runs').filter(r => r.menuDate === boot.serviceDate).forEach(r => {
    meals[r.scopeKey] = compactMeal_(apiMealImpl_(s, r.menuDate, r.unitOid, r.mealName));
  });
  return { builtAt: now.ms || 0, boot, meals };
}

function refreshSnapshot_(store, now) {
  const snap = buildSnapshot_(store, now);
  const text = JSON.stringify(snap);
  const rows = [];
  for (let i = 0; i * SNAPSHOT_CHUNK_ < text.length; i++) rows.push({ part: i, text: text.slice(i * SNAPSHOT_CHUNK_, (i + 1) * SNAPSHOT_CHUNK_) });
  store.save('Snapshot', rows);
  return snap;
}

function readSnapshot_(store) {
  const rows = store.load('Snapshot').sort((a, b) => Number(a.part) - Number(b.part));
  if (!rows.length) return null;
  try { return JSON.parse(rows.map(r => r.text).join('')); } catch (e) { return null; }
}

// JSON that can sit inside <script> without closing it.
function snapshotScriptJson_(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// ---- Apps Script wiring ----

function saveSnapshotCache_(snap) {
  try {
    const text = JSON.stringify(snap);
    const map = { snapshot: String(Math.ceil(text.length / 90000)) };
    for (let i = 0; i * 90000 < text.length; i++) map['snapshot:' + i] = text.slice(i * 90000, (i + 1) * 90000);
    if (text.length < 900000) CacheService.getScriptCache().putAll(map, 6 * 3600);
  } catch (e) { console.log('snapshot cache skipped: ' + e.message); }
}

function rebuildSnapshot_(store) {
  const snap = refreshSnapshot_(store || openStore_(), nyNow_());
  saveSnapshotCache_(snap);
  return snap;
}

// Fast read: script cache, then the Snapshot sheet. Returns null when missing or for another service day.
function currentSnapshot_() {
  const now = nyNow_();
  const today = serviceDate(now.iso, now.minutes);
  let snap = null;
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('snapshot') || 0);
  if (n) {
    const parts = cache.getAll(Array.from({ length: n }, (_, i) => 'snapshot:' + i));
    const chunks = Array.from({ length: n }, (_, i) => parts['snapshot:' + i]);
    if (chunks.every(c => c)) { try { snap = JSON.parse(chunks.join('')); } catch (e) { snap = null; } }
  }
  if (!snap) { snap = readSnapshot_(openStore_()); if (snap) saveSnapshotCache_(snap); }
  if (!snap || snap.boot.serviceDate !== today) return null;
  snap.boot.minutes = now.minutes;
  return snap;
}
