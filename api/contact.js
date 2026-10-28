// Contact form proxy: the page posts here, this adds the shared secret and forwards to Apps Script,
// which sends one email to the owner. Origin check, honeypot, timing and a per-IP limit keep bots out;
// the Apps Script daily cap is the hard limit.

const { EXEC_URL } = require('./read.js');

const ORIGINS = [/^https:\/\/oswego-dining\.vercel\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const MAX_BYTES = 4096;
const MIN_FILL_MS = 3000;
const PER_HOUR = 5;
const HOUR = 3600 * 1000;

// Best effort: one map per warm instance, so a busy bot can still land a few on a fresh instance.
const hits = new Map();

function rateKey(req) {
  const fwd = String((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim();
  return fwd || 'unknown';
}

function limited(key, now) {
  const recent = (hits.get(key) || []).filter(t => now - t < HOUR);
  if (recent.length >= PER_HOUR) { hits.set(key, recent); return true; }
  recent.push(now);
  hits.set(key, recent);
  return false;
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function handler(req, res, fetchImpl, now) {
  const t = typeof now === 'number' ? now : Date.now();
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST' });
  const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || null);
  if (Buffer.byteLength(raw || '', 'utf8') > MAX_BYTES) return send(res, 413, { ok: false, error: 'Too long' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch (e) { body = null; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { ok: false, error: 'Bad request' });
  const origin = String((req.headers && req.headers.origin) || '');
  if (!ORIGINS.some(re => re.test(origin))) return send(res, 403, { ok: false, error: 'Forbidden' });
  // Bots fill the hidden field or submit instantly; they get a quiet success and nothing is sent.
  // fillMs is measured on the phone, so its clock never has to agree with ours.
  if (body.hp || !(Number(body.fillMs) >= MIN_FILL_MS)) return send(res, 200, { ok: true });
  const secret = process.env.CONTACT_SECRET;
  if (!secret) return send(res, 503, { ok: false, error: 'Contact form is not set up' });
  if (limited(rateKey(req), t)) return send(res, 429, { ok: false, error: 'Too many messages' });

  const payload = { action: 'contact', secret, topic: body.topic, message: body.message, email: body.email, context: body.context };
  let out;
  try {
    // Apps Script answers a POST with a redirect to a GET result URL; follow it.
    const r = await (fetchImpl || fetch)(EXEC_URL, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(payload) });
    out = JSON.parse(await r.text());
  } catch (e) {
    return send(res, 502, { ok: false, error: 'Server unavailable' });
  }
  if (!out || typeof out.ok !== 'boolean') return send(res, 502, { ok: false, error: 'Server unavailable' });
  if (out.ok) return send(res, 200, { ok: true });
  if (out.error === 'Limit reached') return send(res, 429, { ok: false, error: 'Limit reached' });
  return send(res, 400, { ok: false, error: String(out.error || 'Could not send') });
}

module.exports = handler;
module.exports.rateKey = rateKey;
module.exports.EXEC_URL = EXEC_URL;
