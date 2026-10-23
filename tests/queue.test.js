const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');

const g = loadGas(['Table.js', 'Queue.js']);
const job = (jobKey, kind, extra) => Object.assign({ jobKey, kind, state: 'pending', attempts: 0, lastAttempt: 0, lastError: '', contextKey: 'c1' }, extra);

test('mergeJobs keeps unfinished work and adds new keys', () => {
  const existing = [job('a', 'item'), job('b', 'item', { state: 'done' })];
  const merged = g.mergeJobs(existing, [job('b', 'item'), job('c', 'item')]);
  assert.strictEqual(merged.length, 3);
  assert.strictEqual(merged.find(j => j.jobKey === 'a').state, 'pending');
  assert.strictEqual(merged.find(j => j.jobKey === 'b').state, 'pending');
});

test('mergeJobs does not reset in-progress jobs', () => {
  const merged = g.mergeJobs([job('a', 'item', { state: 'in_progress', lastAttempt: 5 })], [job('a', 'item')]);
  assert.strictEqual(merged[0].state, 'in_progress');
});

test('claimBatch takes menu jobs first, then one item context', () => {
  const jobs = [job('i1', 'item', { contextKey: 'x' }), job('m1', 'menu', { contextKey: 'm1' }), job('i2', 'item', { contextKey: 'y' }), job('i3', 'item', { contextKey: 'x' })];
  const first = g.claimBatch(jobs, 1000, 10, 60000);
  assert.deepStrictEqual(Array.from(first, j => j.jobKey), ['m1']);
  first.forEach(j => g.completeJob(j, 1000));
  const second = g.claimBatch(jobs, 1000, 10, 60000);
  assert.deepStrictEqual(Array.from(second, j => j.jobKey), ['i1', 'i3']);
  assert.ok(second.every(j => j.state === 'in_progress'));
});

test('stale in-progress jobs are reclaimed', () => {
  const jobs = [job('a', 'item', { state: 'in_progress', lastAttempt: 0 })];
  assert.strictEqual(g.claimBatch(jobs, 1000, 10, 60000).length, 0);
  assert.strictEqual(g.claimBatch(jobs, 100000, 10, 60000).length, 1);
});

test('failJob retries then gives up after max attempts', () => {
  const j = job('a', 'item');
  g.failJob(j, new Error('x'), 1, 3);
  g.failJob(j, new Error('x'), 2, 3);
  assert.strictEqual(j.state, 'retry');
  g.failJob(j, new Error('boom'), 3, 3);
  assert.strictEqual(j.state, 'permanent_error');
  assert.strictEqual(j.lastError, 'boom');
});

test('claimBatch works the earliest menu date first', () => {
  const jobs = [
    job('m2', 'menu', { menuDate: '2026-10-23', contextKey: 'm2' }),
    job('i1', 'item', { menuDate: '2026-10-22', contextKey: 'x' }),
    job('m1', 'menu', { menuDate: '2026-10-22', contextKey: 'm1' }),
  ];
  assert.deepStrictEqual(Array.from(g.claimBatch(jobs, 1, 10, 60000), j => j.jobKey), ['m1']);
  assert.deepStrictEqual(Array.from(g.claimBatch(jobs, 1, 10, 60000), j => j.jobKey), ['i1']);
  assert.deepStrictEqual(Array.from(g.claimBatch(jobs, 1, 10, 60000), j => j.jobKey), ['m2']);
});
