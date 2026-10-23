// Durable scrape-queue state transitions. Pure: the store persists the job objects.
// States: pending → in_progress → done | retry → permanent_error.

function mergeJobs(existing, incoming) {
  const byKey = {};
  existing.forEach(j => { byKey[j.jobKey] = j; });
  incoming.forEach(j => {
    const cur = byKey[j.jobKey];
    if (!cur) { byKey[j.jobKey] = Object.assign({}, j); existing.push(byKey[j.jobKey]); }
    else if (cur.state === 'done' || cur.state === 'permanent_error') Object.assign(cur, j, { state: 'pending', attempts: 0, lastError: '' });
  });
  return existing;
}

function claimable_(j, nowMs, staleMs) {
  return j.state === 'pending' || j.state === 'retry' || (j.state === 'in_progress' && nowMs - Number(j.lastAttempt || 0) > staleMs);
}

// Earliest menu date first. Within a date, menu jobs come first (one at a time), then item jobs
// sharing one context.
function claimBatch(jobs, nowMs, max, staleMs) {
  const open = jobs.filter(j => claimable_(j, nowMs, staleMs));
  if (!open.length) return [];
  const date = open.reduce((m, j) => (String(j.menuDate || '') < m ? String(j.menuDate || '') : m), '\uffff');
  const sameDay = open.filter(j => String(j.menuDate || '') === date);
  const menu = sameDay.find(j => j.kind === 'menu');
  const batch = menu ? [menu] : sameDay.filter(j => j.contextKey === sameDay[0].contextKey).slice(0, max);
  batch.forEach(j => { j.state = 'in_progress'; j.lastAttempt = nowMs; });
  return batch;
}

function completeJob(job, nowMs) {
  job.state = 'done';
  job.lastAttempt = nowMs;
  job.lastError = '';
}

function failJob(job, err, nowMs, maxAttempts) {
  job.attempts = Number(job.attempts || 0) + 1;
  job.lastAttempt = nowMs;
  job.lastError = String((err && err.message) || err).slice(0, 300);
  job.state = job.attempts >= (maxAttempts || 3) ? 'permanent_error' : 'retry';
}
