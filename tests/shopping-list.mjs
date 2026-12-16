import test from 'node:test';
import assert from 'node:assert/strict';
import { makeModule } from '../public/designer/model.js';
import { buildBuyingList, checkedBuyingPlan, localSearchLinks } from '../public/shopping-list.js';
import { decodeProject, backupWorkspace } from '../public/ops-backup.js';
import { executeCommands } from '../public/commands.js';

const shopPart = (values = {}) => ({
  id: 'blank',
  name: 'Blank',
  material: 'Birch plywood',
  width: 80,
  height: 80,
  qty: 1,
  thickness: 19.05,
  edges: [false, false, false, false],
  ...values,
});
function project(parts, settings = {}) {
  return {
    id: 'test',
    name: 'Personal budget',
    parts,
    modules: [],
    settings: { width: 100, height: 100, kerf: 0, margin: 0, useStock: true, ...settings },
  };
}
const stockItem = (id, kind, width, height, extra = {}) => ({
  id,
  kind,
  width,
  height,
  name: 'Birch plywood',
  material: 'Birch plywood',
  thickness: 19.05,
  qty: 1,
  ...extra,
});
const quote = (row, values = {}) => ({
  key: row.key,
  price: 35,
  packQty: 1,
  supplier: 'Example supply',
  checkedAt: '2026-12-02',
  url: 'https://example.test/product',
  ...values,
});

test('owned sheets and offcuts reduce new purchases, and local quotes round to whole packs', () => {
  const p = project([shopPart({ qty: 4 })]);
  const stock = [stockItem('drop', 'offcut', 84, 83), stockItem('owned', 'sheet', 93, 95)];
  let list = buildBuyingList(p, { stock });
  assert.equal(list.offcutsUsed, 1);
  assert.equal(
    list.rows.filter((r) => r.type === 'Sheet stock').reduce((n, r) => n + r.have, 0),
    1,
  );
  const toBuy = list.rows.find((r) => r.quantity > 0);
  assert.equal(toBuy.quantity, 2);
  assert.equal(list.missing, 1);
  p.buyingPlan = checkedBuyingPlan({ area: '02139', quotes: [quote(toBuy, { packQty: 3 })] });
  list = buildBuyingList(p, { stock });
  assert.equal(list.subtotal, 35);
  assert.equal(list.missing, 0);
  assert.equal(list.rows.find((r) => r.quantity > 0).packs, 1);
  assert.equal(
    buildBuyingList(
      { ...p, buyingPlan: undefined },
      { stock: [stockItem('old', 'sheet', 100, 100, { qty: 0, price: 40 })], terms: { currency: 'EUR' } },
    ).missing,
    1,
  );
  assert.equal(
    new URL(localSearchLinks(toBuy, '02139').prices).searchParams.get('q').includes('02139'),
    true,
  );
});

test('short edging reels remain unresolved and hardware report uses current design', () => {
  const p = project([shopPart({ edges: [true, false, false, false], band: 'Birch' })]);
  let list = buildBuyingList(p);
  const edge = list.rows.find((r) => r.unit === 'ft');
  p.buyingPlan = { area: '', quotes: [quote(edge, { packQty: 0.1 })] };
  list = buildBuyingList(p);
  assert.equal(list.rows.find((r) => r.unit === 'ft').shortPack, true);
  assert.equal(list.rows.find((r) => r.unit === 'ft').total, null);
  const workshop = {
    name: 'My pantry',
    id: 'pantry',
    parts: [],
    modules: [makeModule('splitPantry', { id: 'cab' })],
  };
  const result = executeCommands(workshop, [{ tool: 'generate_report', args: { kind: 'shopping_list' } }]);
  assert.equal(result.changed, false);
  const rows = JSON.parse(result.reports[0].content).rows;
  assert.ok(rows.some((r) => r.type === 'Sheet stock' && r.quantity > 0));
  assert.equal(rows.find((r) => r.name.includes('runners')).quantity, 3);
});

test('buying lists allocate hardware on hand across cabinets before rounding purchases', () => {
  const p = {
    ...project([], { width: 2440, height: 1220 }),
    modules: [makeModule('base', { id: 'left' }), makeModule('base', { id: 'right', x: 600 })],
  };
  const screws = (onHand) => {
    const list = buildBuyingList(p, {
      terms: { currency: 'USD' },
      catalog: [{ sku: 'screw-7', name: 'Screws', onHand, packQty: 10, packPrice: 40 }],
    });
    return list.rows.find((r) => r.name === 'Carcass screw');
  };
  const enough = screws(100);
  assert.deepEqual([enough.have, enough.quantity, enough.packs, enough.total], [16, 0, 0, 0]);
  const short = screws(9);
  assert.deepEqual([short.have, short.quantity, short.packs, short.total], [9, 7, 1, 40]);
});

test('local purchase quotes survive project and workspace exports with safe links', () => {
  const p = project([shopPart()]);
  const item = buildBuyingList(p).rows.find((r) => r.type === 'Sheet stock');
  p.buyingPlan = checkedBuyingPlan({ area: 'Sample City', quotes: [quote(item)] });
  assert.deepEqual(decodeProject(JSON.stringify(p)).buyingPlan, p.buyingPlan);
  assert.deepEqual(backupWorkspace({ projects: [p], activeId: p.id }).projects[0].buyingPlan, p.buyingPlan);
  assert.throws(
    () => checkedBuyingPlan({ area: '', quotes: [quote(item, { url: 'javascript:alert(1)' })] }),
    /Invalid/,
  );
});
