// Live local run of the real worker logic against NetNutrition with an in-memory store.
const { loadGas } = require('../load');
const { memStore } = require('../memStore');
const { curlHttp } = require('./curlHttp');
const g = loadGas();
const store = memStore();
const clock = { now: () => Date.now() };
let t = Date.now();
const n = g.enqueueSync_(store, g.createNnClient(curlHttp), '2026-10-22', Date.now(), null, { clock, leaseWaitMs: 0 });
console.log('queued', n, ((Date.now() - t) / 1000).toFixed(1) + 's');
t = Date.now();
const r = g.workQueue_(store, g.createNnClient(curlHttp), clock, Number(process.argv[2] || 60) * 1000);
console.log('processed', r.processed, 'remaining', r.remaining, 'meals', r.mealsCompleted, ((Date.now() - t) / 1000).toFixed(1) + 's');
const states = {}; store.tables.ScrapeQueue.forEach(j => { states[j.state] = (states[j.state] || 0) + 1; });
console.log(states, store.tables.ScrapeQueue.filter(j => j.lastError).slice(0, 3).map(j => j.lastError));
