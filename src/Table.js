// Header-addressed table helpers over plain arrays. Pure: no Apps Script globals.

// Strings that a spreadsheet would read as a formula or number sign get a leading quote.
function safeCell(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

function tableToObjects(table) {
  return table.rows.map(row => {
    const o = {};
    table.headers.forEach((h, i) => {
      let v = row[i];
      o[h] = v === '' || v === undefined ? null : v;
    });
    return o;
  });
}

function objectsToRows(headers, objs) {
  return objs.map(o => headers.map(h => safeCell(o[h])));
}

function upsertRecords(objs, incoming, key) {
  const index = {};
  objs.forEach((o, i) => { index[o[key]] = i; });
  let inserted = 0, updated = 0;
  incoming.forEach(rec => {
    const i = index[rec[key]];
    if (i === undefined) { index[rec[key]] = objs.length; objs.push(Object.assign({}, rec)); inserted++; }
    else { objs[i] = Object.assign({}, objs[i], rec); updated++; }
  });
  return { objs, inserted, updated };
}

function markRemoved(objs, scopeKey, presentKeys) {
  let n = 0;
  objs.forEach(o => {
    if (o.scopeKey === scopeKey && !presentKeys.has(o.recordKey) && o.status !== 'removed') { o.status = 'removed'; n++; }
  });
  return n;
}

function pruneBefore(objs, isoDate) {
  return objs.filter(o => !o.menuDate || String(o.menuDate) >= isoDate);
}

// Sheets cells are stored as plain text; restore declared types. Unknown fields pass through.
function coerceRecord(o, types) {
  Object.keys(types).forEach(k => {
    if (!(k in o)) return;
    const v = o[k];
    if (v === null || v === undefined || v === '') { o[k] = null; return; }
    if (types[k] === 'number') { const n = Number(v); o[k] = isFinite(n) ? n : null; }
    else if (types[k] === 'boolean') o[k] = v === true || String(v).toLowerCase() === 'true';
    else o[k] = String(v);
  });
  return o;
}
