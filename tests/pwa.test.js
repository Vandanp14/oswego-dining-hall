// Home-screen install: manifest, icons and Apple meta tags on the Vercel page.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const WEB = path.join(__dirname, '..', 'web');
const read = f => fs.readFileSync(path.join(WEB, f));
const page = read('index.html').toString();

function pngSize(file) {
  const b = read(file);
  assert.strictEqual(b.toString('ascii', 1, 4), 'PNG', file + ' is not a PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test('manifest has the app identity', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.strictEqual(m.name, 'Oswego Dining');
  assert.strictEqual(m.short_name, 'Dining');
  assert.strictEqual(m.start_url, '/');
  assert.strictEqual(m.scope, '/');
  assert.strictEqual(m.display, 'standalone');
  assert.strictEqual(m.background_color, '#F2F2F7');
  assert.strictEqual(m.theme_color, '#F2F2F7');
  assert.ok(m.icons.some(i => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(m.icons.some(i => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(m.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'));
});

test('every icon exists at its declared size', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  m.icons.forEach(i => {
    const [w, h] = pngSize(i.src.replace(/^\//, ''));
    assert.strictEqual(w + 'x' + h, i.sizes, i.src);
  });
  const touch = (page.match(/rel="apple-touch-icon" href="\/([^"]+)"/) || [])[1];
  assert.ok(touch, 'apple-touch-icon link');
  assert.deepStrictEqual(pngSize(touch), [180, 180]);
});

test('page declares standalone iOS app meta', () => {
  assert.ok(page.includes('<link rel="manifest" href="/manifest.webmanifest">'));
  assert.ok(page.includes('<meta name="apple-mobile-web-app-capable" content="yes">'));
  assert.ok(page.includes('<meta name="mobile-web-app-capable" content="yes">'));
  assert.ok(page.includes('<meta name="apple-mobile-web-app-status-bar-style" content="default">'));
  assert.ok(page.includes('<meta name="apple-mobile-web-app-title" content="Dining">'));
  assert.ok(page.includes('<title>Oswego Dining</title>'));
  assert.ok(page.includes('viewport-fit=cover'));
});

test('Apps Script copy has no Vercel-only links', () => {
  const gas = fs.readFileSync(path.join(__dirname, '..', 'src', 'Index.html'), 'utf8');
  assert.ok(!gas.includes('rel="manifest"'));
  assert.ok(!gas.includes('apple-touch-icon'));
});

test('vercel serves web/ as static files', () => {
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  assert.strictEqual(v.outputDirectory, 'web');
  assert.strictEqual(v.framework, null);
});
