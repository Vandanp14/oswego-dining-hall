const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');

const g = loadGas(['Table.js', 'Queue.js']);
const plain = v => JSON.parse(JSON.stringify(v));

test('safeCell neutralizes formula-like strings only', () => {
  assert.strictEqual(g.safeCell('=SUM(1)'), "'=SUM(1)");
  assert.strictEqual(g.safeCell('+1'), "'+1");
  assert.strictEqual(g.safeCell('-4209'), "'-4209");
  assert.strictEqual(g.safeCell('@x'), "'@x");
  assert.strictEqual(g.safeCell('Baby Carrots'), 'Baby Carrots');
  assert.strictEqual(g.safeCell(12), 12);
  assert.strictEqual(g.safeCell(null), '');
});

test('table rows round-trip through objects and strip the safety quote', () => {
  const headers = ['recordKey', 'itemOid', 'proteinG'];
  const rows = g.objectsToRows(headers, [{ recordKey: 'k', itemOid: '-4209', proteinG: 3 }]);
  assert.deepStrictEqual(plain(rows), [['k', "'-4209", 3]]);
  const back = plain(g.tableToObjects({ headers, rows: [['k', '-4209', 3], ['k2', '', '']] }));
  assert.deepStrictEqual(back[0], { recordKey: 'k', itemOid: '-4209', proteinG: 3 });
  assert.strictEqual(back[1].proteinG, null);
});

test('upsertRecords inserts then updates without duplicates', () => {
  let r = g.upsertRecords([], [{ recordKey: 'a', v: 1, status: 'error' }], 'recordKey');
  assert.strictEqual(r.inserted, 1);
  r = g.upsertRecords(r.objs, [{ recordKey: 'a', v: 2, status: 'ok' }, { recordKey: 'b', v: 3 }], 'recordKey');
  assert.strictEqual(r.objs.length, 2);
  assert.strictEqual(r.updated, 1);
  assert.strictEqual(r.objs.find(o => o.recordKey === 'a').status, 'ok');
});

test('markRemoved only touches rows in scope that are absent', () => {
  const objs = [
    { recordKey: 'a', scopeKey: 's1', status: 'ok' },
    { recordKey: 'b', scopeKey: 's1', status: 'ok' },
    { recordKey: 'c', scopeKey: 's2', status: 'ok' },
  ];
  const n = g.markRemoved(objs, 's1', new Set(['a']));
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(objs.map(o => o.status), ['ok', 'removed', 'ok']);
});

test('pruneBefore drops old menu dates', () => {
  const kept = g.pruneBefore([{ menuDate: '2026-10-18' }, { menuDate: '2026-10-19' }], '2026-10-19');
  assert.deepStrictEqual(plain(kept), [{ menuDate: '2026-10-19' }]);
});

test('coerceRecord restores numbers, booleans and nulls from sheet text', () => {
  const types = { proteinG: 'number', complete: 'boolean', menuDate: 'date', itemOid: 'string' };
  const o = g.coerceRecord({ proteinG: '24', complete: 'TRUE', menuDate: '2026-10-22', itemOid: -4209, fatG: 'x' }, types);
  assert.strictEqual(o.proteinG, 24);
  assert.strictEqual(o.complete, true);
  assert.strictEqual(o.menuDate, '2026-10-22');
  assert.strictEqual(o.itemOid, '-4209');
  assert.strictEqual(g.coerceRecord({ proteinG: '' }, types).proteinG, null);
  assert.strictEqual(g.coerceRecord({ complete: false }, types).complete, false);
  assert.strictEqual(g.coerceRecord({ complete: 'false' }, types).complete, false);
});

test('tableToObjects keeps a real leading apostrophe', () => {
  const back = g.tableToObjects({ headers: ['itemName'], rows: [["'Nduja Pizza"]] });
  assert.strictEqual(back[0].itemName, "'Nduja Pizza");
});
