const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');

test('loads an empty file list into a context', () => {
  const ctx = loadGas([]);
  assert.strictEqual(typeof ctx.console, 'object');
});
