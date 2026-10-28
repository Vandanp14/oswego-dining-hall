// Contact form mail (spec §10): the app's only write. Sends one plain-text email to the owner and stores nothing.
// Reached through the Vercel proxy, which adds the shared secret; the /exec URL alone cannot send mail.

const CONTACT_TOPICS_ = {
  data: 'Wrong allergen or nutrition info', a11y: 'Accessibility barrier', bug: 'Bug', other: 'Other',
};
const CONTACT_DAILY_CAP_ = 50; // consumer MailApp quota is 100/day
const CONTACT_CONTEXT_KEYS_ = ['tab', 'hall', 'date', 'meal', 'itemOid', 'itemName', 'version'];

function contactClean_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max);
}

function validContactEmail_(s) { return /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[A-Za-z]{2,}$/.test(s) && s.length <= 254; }

// deps: {props:{get}, cache:{get,put}, mail:{send({to,subject,body,replyTo?})}, todayISO}
function handleContact_(req, deps) {
  const secret = deps.props.get('CONTACT_SECRET');
  if (!secret || !req || req.secret !== secret) return { ok: false, error: 'Forbidden' };
  const topic = CONTACT_TOPICS_[req.topic];
  if (!topic) return { ok: false, error: 'Bad topic' };
  if (typeof req.message !== 'string') return { ok: false, error: 'Bad message' };
  const message = contactClean_(req.message, 4000).trim();
  if (message.length < 10 || message.length > 2000) return { ok: false, error: 'Bad message' };
  const email = typeof req.email === 'string' ? req.email.trim() : '';
  if (email && !validContactEmail_(email)) return { ok: false, error: 'Bad email' };
  const to = deps.props.get('CONTACT_TO');
  if (!to) return { ok: false, error: 'Could not send' };

  const key = 'contact|' + deps.todayISO;
  const count = Number(deps.cache.get(key)) || 0;
  if (count >= CONTACT_DAILY_CAP_) return { ok: false, error: 'Limit reached' };

  const ctx = req.context && typeof req.context === 'object' ? req.context : {};
  const lines = CONTACT_CONTEXT_KEYS_.filter(k => ctx[k] != null && ctx[k] !== '').map(k => k + ': ' + contactClean_(ctx[k], 200).replace(/\s+/g, ' '));
  const body = [message, '', 'Reply email: ' + (email || '(none)'), '', 'Context:'].concat(lines).join('\n');
  const mail = { to, subject: '[Oswego Dining] ' + topic, body };
  if (email) mail.replyTo = email;
  try { deps.mail.send(mail); } catch (err) { console.log('contact mail failed: ' + err.message); return { ok: false, error: 'Could not send' }; }
  deps.cache.put(key, String(count + 1), 86400);
  return { ok: true };
}

function contactDeps_() {
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  return {
    props: { get: k => props.getProperty(k) },
    cache: { get: k => cache.get(k), put: (k, v, ttl) => cache.put(k, v, ttl) },
    mail: { send: m => MailApp.sendEmail(Object.assign({ to: m.to, subject: m.subject, body: m.body, name: 'Oswego Dining' }, m.replyTo ? { replyTo: m.replyTo } : {})) },
    todayISO: Utilities.formatDate(new Date(), CONFIG.timeZone, 'yyyy-MM-dd'),
  };
}
