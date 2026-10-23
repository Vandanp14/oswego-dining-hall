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
