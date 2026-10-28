// Google Sheets store with the same interface as tests/memStore.js.
// Sheets are read and written by header name; scraped text passes through safeCell.

var SHEET_HEADERS = {
  MenuData: ['recordKey', 'scopeKey', 'menuDate', 'hallName', 'unitOid', 'mealName', 'menuOid', 'courseOid', 'courseName',
    'categoryName', 'itemOid', 'itemName', 'servingUnit', 'servingText', 'caloriesKcal', 'proteinG', 'totalCarbsG', 'fiberG',
    'netCarbsG', 'fatG', 'sugarG', 'sodiumMg', 'ingredientsRaw', 'beefStatus', 'beefReason', 'nutritionStatus',
    'ingredientStatus', 'notes', 'status', 'scrapedAt', 'lastError', 'parserVersion', 'courseIndex', 'traitsJson', 'traitsVersion'],
  ScrapeQueue: ['jobKey', 'kind', 'contextKey', 'state', 'attempts', 'lastAttempt', 'lastError', 'unitOid', 'hallName',
    'menuDate', 'mealName', 'menuOid', 'courseOid', 'itemOid', 'itemName', 'recordKey', 'scopeKey'],
  Labels: ['itemOid', 'fetchedAt', 'parserVersion', 'labelJson'],
  Runs: ['scopeKey', 'menuDate', 'unitOid', 'hallName', 'mealName', 'complete', 'discovered', 'nutritionOk', 'ingredientsOk',
    'beef', 'clear', 'unknown', 'errors', 'updatedAt', 'expectedJson', 'traitsVersion'],
  ChefPicks: ['scopeKey', 'menuDate', 'unitOid', 'mealName', 'mode', 'model', 'title', 'itemsJson', 'totalsJson',
    'generatedAt', 'status', 'error', 'forUpdatedAt', 'goalsVersion', 'failCount', 'nextTryAt', 'lastError', 'manualAt', 'trail', 'platesJson'],
  RunLog: ['at', 'level', 'message'],
};

// Every cell is stored as plain text; these fields are restored to numbers/booleans on load.
var FIELD_TYPES_ = (function () {
  const t = {};
  ['caloriesKcal', 'proteinG', 'totalCarbsG', 'fiberG', 'netCarbsG', 'fatG', 'sugarG', 'sodiumMg', 'scrapedAt', 'attempts',
    'lastAttempt', 'fetchedAt', 'discovered', 'nutritionOk', 'ingredientsOk', 'beef', 'clear', 'unknown', 'errors', 'updatedAt',
    'generatedAt', 'forUpdatedAt', 'failCount', 'nextTryAt', 'manualAt', 'courseIndex'].forEach(k => { t[k] = 'number'; });
  t.complete = 'boolean';
  ['menuDate', 'unitOid', 'menuOid', 'courseOid', 'itemOid', 'recordKey', 'scopeKey', 'jobKey', 'contextKey', 'goalsVersion',
    'servingText', 'servingUnit', 'itemName'].forEach(k => { t[k] = 'string'; });
  return t;
})();

function spreadsheet_() {
  const id = props_().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Run setup() first: SPREADSHEET_ID missing');
  return SpreadsheetApp.openById(id);
}

function sheet_(name) {
  const ss = spreadsheet_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, SHEET_HEADERS[name].length).setNumberFormat('@').setValues([SHEET_HEADERS[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function cellOut_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, CONFIG.timeZone, 'yyyy-MM-dd');
  return v;
}

function openStore_() {
  return {
    load(name) {
      const sh = sheet_(name);
      const last = sh.getLastRow();
      if (last < 2) return [];
      const values = sh.getRange(1, 1, last, sh.getLastColumn()).getValues();
      const headers = values[0].map(String);
      return tableToObjects({ headers, rows: values.slice(1).map(r => r.map(cellOut_)) }).map(o => coerceRecord(o, FIELD_TYPES_));
    },
    // Writes header + rows first, then clears any leftover rows, so a kill mid-save never leaves the sheet empty.
    save(name, objs) {
      const sh = sheet_(name);
      const headers = SHEET_HEADERS[name];
      const oldLast = sh.getLastRow();
      const rows = [headers].concat(objectsToRows(headers, objs));
      sh.getRange(1, 1, rows.length, headers.length).setNumberFormat('@').setValues(rows);
      if (sh.getLastColumn() > headers.length) sh.getRange(1, headers.length + 1, Math.max(oldLast, 1), sh.getLastColumn() - headers.length).clearContent();
      if (oldLast > rows.length) sh.getRange(rows.length + 1, 1, oldLast - rows.length, sh.getLastColumn()).clearContent();
    },
    withLock(fn) {
      const lock = LockService.getScriptLock();
      lock.waitLock(30000);
      try { return fn(); } finally { lock.releaseLock(); }
    },
    getProp(k) { return props_().getProperty(k); },
    setProp(k, v) { props_().setProperty(k, String(v)); },
  };
}

function logRun_(level, message) {
  try { sheet_('RunLog').appendRow([new Date(), level, safeCell(String(message).slice(0, 500))]); } catch (e) { console.log(level, message); }
}
