// Sync curl adapter matching httpFn(req) -> {code, headers, body}. Dev-only live testing.
const { execFileSync } = require('child_process');

function curlHttp(req) {
  const args = ['-s', '-i', '-m', '60', '-X', req.method.toUpperCase()];
  Object.entries(req.headers || {}).forEach(([k, v]) => { if (v) args.push('-H', k + ': ' + v); });
  if (req.payload) Object.entries(req.payload).forEach(([k, v]) => args.push('--data-urlencode', k + '=' + v));
  if (req.json) args.push('-H', 'Content-Type: application/json', '--data-binary', JSON.stringify(req.json));
  args.push(req.url);
  const out = execFileSync('curl', args, { maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
  const split = out.indexOf('\r\n\r\n');
  const head = out.slice(0, split).split('\r\n');
  const code = Number((head[0].match(/\s(\d{3})/) || [])[1]);
  const headers = {};
  head.slice(1).forEach(line => {
    const i = line.indexOf(':');
    const k = line.slice(0, i).trim().toLowerCase() === 'set-cookie' ? 'Set-Cookie' : line.slice(0, i).trim();
    const v = line.slice(i + 1).trim();
    headers[k] = k === 'Set-Cookie' ? [].concat(headers[k] || [], v) : v;
  });
  return { code, headers, body: out.slice(split + 4) };
}

module.exports = { curlHttp };
