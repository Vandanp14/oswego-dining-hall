/** SUNY Oswego NetNutrition scraper. Run setup() once. */
const NN = {
  root: 'https://netnutrition.cbord.com',
  path: '/nn-prod/oswego',
  sheet: 'MenuData',
  logSheet: 'RunLog',
  batchSize: 35,
  maxMillis: 4.5 * 60 * 1000,
  columns: ['date','diningHall','unitOid','meal','menuOid','category','itemOid','name','serving','calories','protein','carbs','fat','fiber','sugar','sodium','status','updatedAt']
};

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SPREADSHEET_ID')) {
    const ss = SpreadsheetApp.create('Oswego NetNutrition Menu Data');
    props.setProperty('SPREADSHEET_ID', ss.getId());
    Logger.log('Spreadsheet: ' + ss.getUrl());
  }
  const ss = SpreadsheetApp.openById(props.getProperty('SPREADSHEET_ID'));
  let sheet = ss.getSheetByName(NN.sheet) || ss.insertSheet(NN.sheet);
  if (sheet.getLastRow() === 0) sheet.appendRow(NN.columns);
  let logs = ss.getSheetByName(NN.logSheet) || ss.insertSheet(NN.logSheet);
  if (logs.getLastRow() === 0) logs.appendRow(['time','level','message']);
  ScriptApp.getProjectTriggers().filter(t => ['runDaily','continueBatch'].includes(t.getHandlerFunction())).forEach(t => ScriptApp.deleteTrigger(t));
  // Daily trigger intentionally disabled until Cooper navigation, ingredients, and menu dates are validated.
  Logger.log('Setup complete (automatic scraping disabled): ' + ss.getUrl());
}

function log_(level, msg) {
  Logger.log(level + ': ' + msg);
  try {
    const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (id) SpreadsheetApp.openById(id).getSheetByName(NN.logSheet).appendRow([new Date(),level,String(msg).slice(0,3000)]);
  } catch (e) { Logger.log('Log sheet unavailable: ' + e); }
}

function cookiesFrom_(response, jar) {
  const headers = response.getAllHeaders();
  const raw = headers['Set-Cookie'] || headers['set-cookie'] || [];
  const list = Array.isArray(raw) ? raw : [raw];
  list.forEach(c => {
    // Apps Script normally exposes each Set-Cookie as a separate entry.
    // Split at cookie attribute boundary, never log values.
    const first = String(c).split(';')[0];
    const p = first.indexOf('=');
    if (p > 0) jar[first.slice(0,p).trim()] = first.slice(p+1).trim();
  });
}
function cookieString_(jar) { return Object.keys(jar).map(k => k + '=' + jar[k]).join('; '); }
function fetch_(session, endpoint, payload) {
  const opts = {
    method: payload ? 'post' : 'get',
    followRedirects: false,
    muteHttpExceptions: true,
    headers: {Cookie: cookieString_(session.jar), Referer: NN.root + NN.path, 'X-Requested-With': 'XMLHttpRequest'}
  };
  if (payload) { opts.contentType = 'application/x-www-form-urlencoded'; opts.payload = payload; }
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = UrlFetchApp.fetch(NN.root + NN.path + endpoint, opts);
      cookiesFrom_(response, session.jar);
      const status = response.getResponseCode();
      if (status === 200) return response.getContentText();
      if (status === 429 || status >= 500) { Utilities.sleep(500 * (attempt + 1)); continue; }
      throw new Error(endpoint + ' returned HTTP ' + status + ' (redirect: ' + (response.getHeaders().Location || 'none') + ')');
    } catch (e) { if (attempt === 2) throw e; Utilities.sleep(500 * (attempt + 1)); }
  }
  throw new Error('Failed ' + endpoint);
}
function session_() {
  const jar = {};
  const url = NN.root + NN.path;
  const first = UrlFetchApp.fetch(url, {followRedirects:false,muteHttpExceptions:true});
  cookiesFrom_(first, jar);
  const second = UrlFetchApp.fetch(url, {followRedirects:false,muteHttpExceptions:true,headers:{Cookie:cookieString_(jar)}});
  cookiesFrom_(second, jar);
  if (second.getResponseCode() !== 200) throw new Error('Session initialization failed: ' + second.getResponseCode());
  return {jar:jar, home:second.getContentText()};
}
function decode_(s) {
  return String(s || '').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n));
}
function plain_(html) { return decode_(String(html||'').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim(); }
function panel_(json, name) {
  const obj = JSON.parse(json);
  if (!obj.success || !Array.isArray(obj.panels)) throw new Error('Invalid NetNutrition response');
  const p = obj.panels.find(x => x.id === name);
  return p ? p.html || '' : '';
}
function discoverUnits_(html) {
  // NetNutrition typically renders clickable unit elements with unitOid in handlers or attributes.
  const found = new Map();
  const re = /(?:selectUnitFromUnitsList|SelectUnitFromUnitsList)\s*\(\s*(?:this\s*,\s*)?['"]?(\d+)['"]?/gi;
  for (const m of html.matchAll(re)) {
    const near = html.slice(Math.max(0,m.index-350),Math.min(html.length,m.index+350));
    const label = plain_(near.match(/(?:title|aria-label)=['"]([^'"]+)['"]/i)?.[1] || '');
    found.set(m[1], {id:m[1],name:label || 'Dining Hall ' + m[1]});
  }
  // Attribute fallback. Review the discovery log if your installation uses another format.
  for (const m of html.matchAll(/data-(?:unitoid|unit-oid)=['"](\d+)['"]/gi)) {
    if (!found.has(m[1])) found.set(m[1],{id:m[1],name:'Dining Hall '+m[1]});
  }
  return [...found.values()];
}
function discoverMenus_(html) {
  const found = new Map();
  for (const m of html.matchAll(/(?:selectMenu|SelectMenu)\s*\(\s*(?:this\s*,\s*)?['"]?(\d+)['"]?/gi)) {
    const nearby = html.slice(Math.max(0,m.index-250),Math.min(html.length,m.index+250));
    found.set(m[1],{id:m[1],name:plain_(nearby.match(/title=['"]([^'"]+)['"]/i)?.[1] || '') || 'Menu '+m[1]});
  }
  for (const m of html.matchAll(/data-(?:menuoid|menu-oid)=['"](\d+)['"]/gi)) {
    if (!found.has(m[1])) found.set(m[1],{id:m[1],name:'Menu '+m[1]});
  }
  return [...found.values()];
}
function discoverItems_(html) {
  const found = new Map();
  const rows = html.match(/<tr\b[^>]*class=['"][^'"]*cbo_nn_itemPrimaryRow[^'"]*['"][\s\S]*?<\/tr>/gi) || [];
  rows.forEach(row => {
    const id = row.match(/data-detailoid=['"](\d+)['"]/i)?.[1];
    if (!id) return;
    const title = row.match(/title=['"]Enlarge item image and view description for\s+([^'"]+)['"]/i)?.[1];
    const category = row.match(/data-categoryid=['"](\d+)['"]/i)?.[1] || '';
    if (!found.has(id)) found.set(id,{id:id,name:decode_(title||''),category:category});
  });
  // Fallback: at least retain all IDs even if row HTML changes.
  for (const m of html.matchAll(/data-detailoid=['"](\d+)['"]/gi)) {
    if (!found.has(m[1])) found.set(m[1],{id:m[1],name:'',category:''});
  }
  return [...found.values()];
}
function parseNutrition_(html,id) {
  if (!html || !html.includes('nutritionLabel')) return null;
  const text = plain_(html);
  const num = re => { const m = text.match(re); return m ? Number(m[1]) : null; };
  const name = text.match(/^(.*?)\s+Nutrition Information/);
  const serving = text.match(/Serving Size:\s*(.*?)\s*Amount Per Serving/);
  return {
    id:id, name:name ? name[1].trim() : '', serving:serving ? serving[1].trim() : '',
    calories:num(/\bCalories\s+(\d+(?:\.\d+)?)/), protein:num(/\bProtein\s+(\d+(?:\.\d+)?)g/),
    carbs:num(/\bTotal Carbohydrate\s+(\d+(?:\.\d+)?)g/),fat:num(/\bTotal Fat\s+(\d+(?:\.\d+)?)g/),
    fiber:num(/\bDietary Fiber\s+(\d+(?:\.\d+)?)g/),sugar:num(/\bSugars\s+(\d+(?:\.\d+)?)g/),
    sodium:num(/\bSodium\s+(\d+(?:\.\d+)?)mg/)
  };
}
function today_() { return Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyy-MM-dd'); }
function saveRows_(rows) {
  if (!rows.length) return;
  const sheet = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')).getSheetByName(NN.sheet);
  const existing = sheet.getLastRow() > 1 ? sheet.getRange(2,1,sheet.getLastRow()-1,18).getValues() : [];
  const seen = new Set(existing.map(r => [r[0],r[2],r[4],r[6]].join('|')));
  const fresh = rows.filter(r => !seen.has([r[0],r[2],r[4],r[6]].join('|')));
  if (fresh.length) sheet.getRange(sheet.getLastRow()+1,1,fresh.length,18).setValues(fresh);
  log_('INFO','Saved '+fresh.length+' new rows ('+rows.length+' received)');
}
function queueKey_() { return 'NN_QUEUE'; }
function runDaily() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const session = session_();
    const units = discoverUnits_(session.home);
    log_('INFO','Discovered units: '+JSON.stringify(units));
    if (!units.length) {
      log_('WARN','Automatic unit discovery needs adaptation. Inspect the homepage HTML for unit IDs. No daily data written.');
      return;
    }
    const queue = [];
    for (const unit of units) {
      const response = fetch_(session,'/Unit/SelectUnitFromUnitsList',{unitOid:unit.id});
      const menus = discoverMenus_(panel_(response,'menuPanel'));
      log_('INFO','Unit '+unit.id+' menus: '+JSON.stringify(menus));
      for (const menu of menus) {
        const menuResponse = fetch_(session,'/Menu/SelectMenu',{menuOid:menu.id});
        const items = discoverItems_(panel_(menuResponse,'itemPanel'));
        log_('INFO','Unit '+unit.id+' menu '+menu.id+' items: '+items.length);
        items.forEach(item => queue.push({date:today_(),unit:unit,menu:menu,item:item}));
      }
    }
    if (!queue.length) { log_('WARN','No items discovered. Check menu discovery.'); return; }
    PropertiesService.getScriptProperties().setProperty(queueKey_(),JSON.stringify(queue));
    continueBatch();
  } catch(e) { log_('ERROR',e.stack || e); throw e; }
  finally { lock.releaseLock(); }
}
function continueBatch() {
  const props = PropertiesService.getScriptProperties();
  const queue = JSON.parse(props.getProperty(queueKey_()) || '[]');
  if (!queue.length) { clearContinuation_(); return; }
  const start = Date.now();
  const batch = queue.splice(0,NN.batchSize);
  const grouped = new Map();
  batch.forEach(q => {
    const key=q.unit.id+'|'+q.menu.id;
    if (!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key).push(q);
  });
  const rows=[];
  let processed=0;
  for (const entries of grouped.values()) {
    const session=session_();
    fetch_(session,'/Unit/SelectUnitFromUnitsList',{unitOid:entries[0].unit.id});
    fetch_(session,'/Menu/SelectMenu',{menuOid:entries[0].menu.id});
    for (const q of entries) {
      if (Date.now()-start>NN.maxMillis) break;
      try {
        const html=fetch_(session,'/NutritionDetail/ShowItemNutritionLabel',{detailOid:q.item.id});
        const n=parseNutrition_(html,q.item.id);
        const status=n?'ok':'empty';
        rows.push([q.date,q.unit.name,q.unit.id,q.menu.name,q.menu.id,q.item.category,q.item.id,n?.name||q.item.name,n?.serving||'',n?.calories??'',n?.protein??'',n?.carbs??'',n?.fat??'',n?.fiber??'',n?.sugar??'',n?.sodium??'',status,new Date()]);
      } catch(e) {
        log_('WARN','Item '+q.item.id+': '+e.message);
        rows.push([q.date,q.unit.name,q.unit.id,q.menu.name,q.menu.id,q.item.category,q.item.id,q.item.name,'','','','','','','','', 'error',new Date()]);
      }
      processed++;
    }
    if (Date.now()-start>NN.maxMillis) break;
  }
  // Items not processed due to time remain at front of queue.
  const leftovers=batch.slice(processed);
  const remaining=leftovers.concat(queue);
  saveRows_(rows);
  props.setProperty(queueKey_(),JSON.stringify(remaining));
  log_('INFO','Batch processed '+processed+'; remaining '+remaining.length);
  if (remaining.length) scheduleContinuation_(); else clearContinuation_();
}
function clearContinuation_() {
  ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='continueBatch').forEach(t=>ScriptApp.deleteTrigger(t));
}
function scheduleContinuation_() {
  clearContinuation_();
  ScriptApp.newTrigger('continueBatch').timeBased().after(60*1000).create();
}
function testDiscovery() {
  const session=session_();
  const units=discoverUnits_(session.home);
  Logger.log('Discovered units: '+JSON.stringify(units));
  Logger.log('Homepage unitOid occurrences: '+(session.home.match(/unitOid|selectUnitFromUnitsList/gi)||[]).length);
  if (!units.length) Logger.log('No units detected: discovery selectors need adapting to Oswego HTML.');
}

// ===== OSWEGO FOOD ADVISOR WEB DASHBOARD =====
// Do not enable setup()'s daily trigger until complete menu discovery is verified.
const ADVISOR_TARGETS = {calories:1400,protein:160,netCarbs:50,fat:62};
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Oswego Food Advisor')
    .addMetaTag('viewport','width=device-width, initial-scale=1');
}
function advisorFoods() {
  const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if(!id) return {items:[],warning:'Run setup() first'};
  const sh=SpreadsheetApp.openById(id).getSheetByName(NN.sheet);
  if(!sh||sh.getLastRow()<2)return {items:[],warning:'No foods loaded yet'};
  const v=sh.getRange(2,1,sh.getLastRow()-1,NN.columns.length).getValues();
  return {items:v.map(r=>({
    date:r[0] instanceof Date?Utilities.formatDate(r[0],'America/New_York','yyyy-MM-dd'):String(r[0]||''),
    hall:String(r[1]||''),unitId:String(r[2]||''),meal:String(r[3]||''),menuId:String(r[4]||''),
    station:String(r[5]||''),id:String(r[6]||''),name:String(r[7]||''),serving:String(r[8]||''),
    calories:advisorNumber_(r[9]),protein:advisorNumber_(r[10]),carbs:advisorNumber_(r[11]),
    fat:advisorNumber_(r[12]),fiber:advisorNumber_(r[13]),sugar:advisorNumber_(r[14]),
    sodium:advisorNumber_(r[15]),ingredients:'',status:String(r[16]||''),
    beefStatus:'unknown'
  })).filter(x=>x.status==='ok'),warning:'Current scraper has not extracted ingredients, actual menu dates, or Cooper courses. Recommendations are withheld until dietary data is verified.'};
}
function advisorNumber_(v){return v===''||v===null||v===undefined?null:Number(v);}

// Test actual nutrition-label ingredient extraction on a verified ID.
function inspectIngredients() {
  const s=session_();
  fetch_(s,'/Unit/SelectUnitFromUnitsList',{unitOid:'1'});
  fetch_(s,'/Menu/SelectMenu',{menuOid:'9527038'});
  const html=fetch_(s,'/NutritionDetail/ShowItemNutritionLabel',{detailOid:'301577286'});
  const text=plain_(html);
  const pos=text.search(/Ingredients\s*:/i);
  Logger.log('Ingredients label found: '+(pos>=0));
  Logger.log('Label tail: '+text.slice(pos>=0?pos:Math.max(0,text.length-1300),Math.min(text.length,(pos>=0?pos:Math.max(0,text.length-1300))+1700)));
}