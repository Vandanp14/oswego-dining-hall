// Google Sheets store with the same interface as tests/memStore.js.
// Sheets are read and written by header name; scraped text passes through safeCell.

var SHEET_HEADERS = {
  MenuData: ['recordKey', 'scopeKey', 'menuDate', 'hallName', 'unitOid', 'mealName', 'menuOid', 'courseOid', 'courseName',
    'categoryName', 'itemOid', 'itemName', 'servingUnit', 'servingText', 'caloriesKcal', 'proteinG', 'totalCarbsG', 'fiberG',
    'netCarbsG', 'fatG', 'sugarG', 'sodiumMg', 'ingredientsRaw', 'beefStatus', 'beefReason', 'nutritionStatus',
    'ingredientStatus', 'notes', 'status', 'scrapedAt', 'lastError', 'parserVersion'],
  ScrapeQueue: ['jobKey', 'kind', 'contextKey', 'state', 'attempts', 'lastAttempt', 'lastError', 'unitOid', 'hallName',
    'menuDate', 'mealName', 'menuOid', 'courseOid', 'itemOid', 'itemName', 'recordKey', 'scopeKey'],
  Labels: ['itemOid', 'fetchedAt', 'parserVersion', 'html'],
  Runs: ['scopeKey', 'menuDate', 'unitOid', 'hallName', 'mealName', 'complete', 'discovered', 'nutritionOk', 'ingredientsOk',
    'beef', 'clear', 'unknown', 'errors', 'updatedAt', 'chefStale', 'expectedJson'],
  ChefPicks: ['scopeKey', 'menuDate', 'unitOid', 'mealName', 'mode', 'model', 'title', 'itemsJson', 'totalsJson',
    'generatedAt', 'status', 'error', 'manualAt', 'manualCountDay', 'manualCount'],
  RunLog: ['at', 'level', 'message'],
};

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
    sh.getRange(1, 1, 1, SHEET_HEADERS[name].length).setValues([SHEET_HEADERS[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function openStore_() {
  return {
    load(name) {
      const sh = sheet_(name);
      const last = sh.getLastRow();
      if (last < 2) return [];
      const width = sh.getLastColumn();
      const values = sh.getRange(1, 1, last, width).getValues();
      return tableToObjects({ headers: values[0].map(String), rows: values.slice(1) });
    },
    save(name, objs) {
      const sh = sheet_(name);
      const headers = SHEET_HEADERS[name];
      const last = sh.getLastRow();
      if (last > 1) sh.getRange(2, 1, last - 1, sh.getLastColumn()).clearContent();
      if (objs.length) sh.getRange(2, 1, objs.length, headers.length).setValues(objectsToRows(headers, objs));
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
