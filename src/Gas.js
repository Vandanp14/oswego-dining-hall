// Apps Script adapters. The only file besides Store/Triggers/Api that touches GAS globals.

// Fetches made in this execution; flushFetches_ adds them to the day's total once per run.
var FETCHES_ = 0;

function flushFetches_(store) {
  const n = FETCHES_;
  FETCHES_ = 0;
  if (!n) return;
  try { addFetches_(store, nyNow_().iso, n); } catch (e) { console.log('fetch count skipped: ' + e.message); }
}

function gasHttp_(req) {
  const opts = { method: req.method, headers: req.headers, muteHttpExceptions: true, followRedirects: false };
  if (req.payload) { opts.payload = req.payload; opts.contentType = 'application/x-www-form-urlencoded'; }
  if (req.json) { opts.payload = JSON.stringify(req.json); opts.contentType = 'application/json'; }
  FETCHES_++;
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

// Chunked JSON in the script cache (values max 100 KB each). Values over ~2.2 MB are skipped and logged.
function putJsonCache_(key, value, ttlSec) {
  try {
    const text = JSON.stringify(value);
    const size = 90000;
    const map = {};
    let n = 0;
    for (; n * size < text.length; n++) map[key + ':' + n] = text.slice(n * size, (n + 1) * size);
    map[key] = String(n);
    if (n <= 25) CacheService.getScriptCache().putAll(map, ttlSec);
    else console.log('cache put skipped: ' + key + ' is ' + text.length + ' chars');
  } catch (e) { console.log('cache put skipped: ' + e.message); }
}

function getJsonCache_(key) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get(key) || 0);
  if (!n) return null;
  const parts = cache.getAll(Array.from({ length: n }, (_, i) => key + ':' + i));
  const chunks = Array.from({ length: n }, (_, i) => parts[key + ':' + i]);
  if (!chunks.every(c => c)) return null;
  try { return JSON.parse(chunks.join('')); } catch (e) { return null; }
}
