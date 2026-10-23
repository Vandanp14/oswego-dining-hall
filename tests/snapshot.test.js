const test = require('node:test');
const assert = require('node:assert');
const { loadGas } = require('./load');
const { memStore } = require('./memStore');

const g = loadGas(['Config.js', 'Table.js', 'Rank.js', 'ServiceDay.js', 'ChefLogic.js', 'Gemini.js', 'Chef.js', 'Api.js', 'Snapshot.js']);

const row = (date, meal, id, extra) => Object.assign({
  recordKey: [date, '1', meal, id].join('|'), scopeKey: [date, '1', meal].join('|'), menuDate: date, unitOid: '1', mealName: meal,
  itemOid: id, itemName: 'Item ' + id, servingText: '1 ea', caloriesKcal: 200, proteinG: 25, totalCarbsG: 3, fiberG: 1, netCarbsG: 2,
  fatG: 6, ingredientsRaw: 'chicken', beefStatus: 'clear', beefReason: 'ok', nutritionStatus: 'ok', ingredientStatus: 'ok', status: 'ok',
}, extra);

function store() {
  return memStore({
    MenuData: [row('2026-10-22', 'Dinner', 'A'), row('2026-10-22', 'Dinner', 'B', { proteinG: 40 }),
      row('2026-10-22', 'Dinner', 'BEEF', { beefStatus: 'beef' }), row('2026-10-23', 'Dinner', 'T')],
    Runs: [
      { scopeKey: '2026-10-22|1|Dinner', menuDate: '2026-10-22', unitOid: '1', mealName: 'Dinner', complete: true, discovered: 3, updatedAt: 5 },
      { scopeKey: '2026-10-23|1|Dinner', menuDate: '2026-10-23', unitOid: '1', mealName: 'Dinner', complete: true, discovered: 1, updatedAt: 5 },
    ],
  });
}

test('snapshot holds only today with ranks merged into the item list', () => {
  const s = JSON.parse(JSON.stringify(g.buildSnapshot_(store(), { iso: '2026-10-22', minutes: 1000 })));
  assert.strictEqual(s.boot.serviceDate, '2026-10-22');
  assert.deepStrictEqual(Object.keys(s.meals), ['2026-10-22|1|Dinner']);
  const m = s.meals['2026-10-22|1|Dinner'];
  assert.strictEqual(m.picks, undefined);
  assert.strictEqual(m.all.length, 3);
  assert.strictEqual(m.all.find(i => i.itemOid === 'B').rank, 1);
  assert.strictEqual(m.all.find(i => i.itemOid === 'BEEF').rank, undefined);
  assert.strictEqual(m.all.find(i => i.itemOid === 'A').ingredientsRaw, 'chicken');
  assert.strictEqual(m.coverage.complete, true);
});

test('snapshot is saved and read back through the store', () => {
  const st = store();
  st.setProp('GEMINI_API_KEY', 'AIzaSECRET');
  const s = g.refreshSnapshot_(st, { iso: '2026-10-22', minutes: 1000 });
  const back = g.readSnapshot_(st);
  assert.strictEqual(back.boot.serviceDate, '2026-10-22');
  assert.ok(!/AIza|GEMINI|SPREADSHEET/.test(JSON.stringify(s)));
});

test('snapshot json is safe to inline in a script tag', () => {
  const st = store();
  st.save('MenuData', st.load('MenuData').concat([row('2026-10-22', 'Dinner', 'X', { itemName: '</script><b>x' })]));
  const text = g.snapshotScriptJson_(g.buildSnapshot_(st, { iso: '2026-10-22', minutes: 1000 }));
  assert.ok(!text.includes('</script>'));
  assert.ok(!text.includes('<'));
});
