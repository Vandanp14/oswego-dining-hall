// Generates src/Index.html (served by Apps Script at the old link) from web/index.html (served by Vercel).
const fs = require('fs');
const path = require('path');

const MARKER = '<script>window.__BOOT = null;</script>';
const GAS_BOOT = '<script>window.__BOOT = <?!= bootJson ?>;</script>';
const NOTE = '<!-- GENERATED from web/index.html by scripts/sync-gas-ui.js — do not edit -->';

function syncGasUi(html) {
  if (!html.includes(MARKER)) throw new Error('web/index.html is missing the boot marker ' + MARKER);
  const lines = html.replace(MARKER, GAS_BOOT).split('\n')
    // Manifest and icon paths exist only on Vercel; Apps Script sets its own favicon.
    .filter(l => !/rel="(manifest|apple-touch-icon|icon)"/.test(l));
  // The note goes after the doctype so the page stays in standards mode.
  lines.splice(1, 0, NOTE);
  return lines.join('\n');
}

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const out = syncGasUi(fs.readFileSync(path.join(root, 'web', 'index.html'), 'utf8'));
  fs.writeFileSync(path.join(root, 'src', 'Index.html'), out);
  console.log('wrote src/Index.html');
}

module.exports = { syncGasUi };
