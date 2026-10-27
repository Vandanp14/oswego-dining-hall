// Read proxy in front of the Apps Script JSON API. Vercel's CDN keeps each answer for a few minutes,
// so Apps Script sees about one request per URL however many phones ask. Reads only: writes never pass.

const EXEC_URL = 'https://script.google.com/macros/s/AKfycbyc-GS9eQPFQggi072DWR9RyLmHk9aygbjiFAP03PjtFCkYhXYdS8fTil_9OjrQoNWXFw/exec';

// Exactly the argument shapes the page sends, so junk can't mint new CDN cache keys that each cost an Apps Script run.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHAPES = {
  day: a => a.length === 1 && DATE.test(a[0]),
  status: a => a.length === 0,
  ingredients: a => a.length === 3 && DATE.test(a[0]) && /^\d{1,3}$/.test(a[1]) && /^[A-Za-z][A-Za-z &'-]{0,29}$/.test(a[2]),
};

function upstreamUrl(query) {
  const q = query || {};
  if (!Object.prototype.hasOwnProperty.call(SHAPES, q.action)) return null;
  if (Object.keys(q).some(k => k !== 'action' && k !== 'args')) return null;
  let args;
  try { args = JSON.parse(q.args); } catch (e) { return null; }
  if (!Array.isArray(args) || !args.every(a => typeof a === 'string') || !SHAPES[q.action](args)) return null;
  return EXEC_URL + '?action=' + q.action + '&args=' + encodeURIComponent(JSON.stringify(args));
}

// Complete answers stay 5 min (served stale up to an hour while refreshing); half-built days and live status 60 s; errors never.
function cdnHeaderFor(body, action) {
  if (!body || body.ok !== true) return 'no-store';
  if (action === 'status') return 's-maxage=60';
  if (body.data && body.data.complete === false) return 's-maxage=60';
  return 's-maxage=300, stale-while-revalidate=3600';
}

function send(res, status, text, cdn) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('CDN-Cache-Control', cdn);
  res.end(text);
}

async function handler(req, res, fetchImpl) {
  if (req.method !== 'GET') return send(res, 405, JSON.stringify({ ok: false, error: 'Use GET' }), 'no-store');
  const url = upstreamUrl(req.query);
  if (!url) return send(res, 400, JSON.stringify({ ok: false, error: 'Bad request' }), 'no-store');
  let text, body;
  try {
    const r = await (fetchImpl || fetch)(url);
    text = await r.text();
    body = JSON.parse(text);
  } catch (e) {
    return send(res, 502, JSON.stringify({ ok: false, error: 'Server unavailable' }), 'no-store');
  }
  if (!body || typeof body.ok !== 'boolean') return send(res, 502, JSON.stringify({ ok: false, error: 'Server unavailable' }), 'no-store');
  return send(res, 200, text, cdnHeaderFor(body, req.query.action));
}

module.exports = handler;
module.exports.upstreamUrl = upstreamUrl;
module.exports.cdnHeaderFor = cdnHeaderFor;
module.exports.EXEC_URL = EXEC_URL;
