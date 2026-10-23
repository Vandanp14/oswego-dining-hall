// In-memory stand-in for src/Store.js openStore_(): same interface, no Sheets.
function memStore(initial) {
  const tables = {};
  const props = {};
  const saves = {};
  Object.keys(initial || {}).forEach(k => { tables[k] = JSON.parse(JSON.stringify(initial[k])); });
  return {
    load(name) { return JSON.parse(JSON.stringify(tables[name] || [])); },
    save(name, objs) { saves[name] = (saves[name] || 0) + 1; tables[name] = JSON.parse(JSON.stringify(objs)); },
    withLock(fn) { return fn(); },
    getProp(k) { return props[k] === undefined ? null : props[k]; },
    setProp(k, v) { props[k] = String(v); },
    tables,
    saves,
  };
}

module.exports = { memStore };
