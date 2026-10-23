// Apps Script adapters. The only file besides Store/Triggers/Api that touches GAS globals.

function gasHttp_(req) {
  const opts = { method: req.method, headers: req.headers, muteHttpExceptions: true, followRedirects: false };
  if (req.payload) { opts.payload = req.payload; opts.contentType = 'application/x-www-form-urlencoded'; }
  if (req.json) { opts.payload = JSON.stringify(req.json); opts.contentType = 'application/json'; }
  const res = UrlFetchApp.fetch(req.url, opts);
  return { code: res.getResponseCode(), headers: res.getAllHeaders(), body: res.getContentText() };
}

function nyNow_() {
  const d = new Date();
  const iso = Utilities.formatDate(d, CONFIG.timeZone, 'yyyy-MM-dd');
  const hm = Utilities.formatDate(d, CONFIG.timeZone, 'H:m').split(':');
  return { iso, minutes: Number(hm[0]) * 60 + Number(hm[1]), ms: d.getTime() };
}

function props_() { return PropertiesService.getScriptProperties(); }

// JSON cache with chunking (CacheService values max 100 KB). Returns compute() result, cached for ttlSec.
function cachedJson_(key, ttlSec, compute) {
  const cache = CacheService.getScriptCache();
  const head = cache.get(key);
  if (head) {
    const n = Number(head);
    const parts = cache.getAll(Array.from({ length: n }, (_, i) => key + ':' + i));
    const chunks = Array.from({ length: n }, (_, i) => parts[key + ':' + i]);
    if (chunks.every(c => c !== undefined && c !== null)) return JSON.parse(chunks.join(''));
  }
  const value = compute();
  try {
    const text = JSON.stringify(value);
    const size = 90000;
    const map = {};
    for (let i = 0; i * size < text.length; i++) map[key + ':' + i] = text.slice(i * size, (i + 1) * size);
    map[key] = String(Object.keys(map).length);
    if (text.length < 9 * size) cache.putAll(map, ttlSec);
  } catch (e) { console.log('cache skipped: ' + e.message); }
  return value;
}
