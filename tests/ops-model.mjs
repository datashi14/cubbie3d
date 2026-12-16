import test from 'node:test';
import assert from 'node:assert/strict';
import {
  keepable,
  collectOffcuts,
  allocateBands,
  costJob,
  parseCatalog,
  makeProposal,
  defaultOption,
  baseTerms,
} from '../public/ops-model.js';
import { customerSnapshot, documentHtml } from '../public/ops-proposal.js';
import { buildProject, makeModule } from '../public/designer/model.js';
const panel = {
  name: 'Shelf',
  width: 500,
  height: 100,
  qty: 2,
  material: 'Birch',
  edges: [true, false, false, false],
};
test('recover qualifying leftovers once per project sheet and location', () => {
  const p = { id: 'a', name: 'Kitchen' },
    s = [
      {
        material: 'Birch',
        offcuts: [
          { x: 10, y: 0, width: 800, height: 170 },
          { x: 1, y: 5, width: 99, height: 2010 },
        ],
      },
    ];
  assert.ok(keepable({ width: 1500, height: 100 }));
  assert.ok(!keepable({ width: 1500, height: 99 }));
  const rows = collectOffcuts(p, s, undefined, []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'offcut');
  assert.deepEqual(collectOffcuts(p, s, undefined, rows), []);
});
test('band planner fits longest edges to shortest compatible reel with end trim', () => {
  const parts = [panel, { ...panel, name: 'Drawer', width: 100, qty: 1 }];
  const stock = [
    { id: 'a', kind: 'band', material: 'Oak', height: 650, qty: 1 },
    { id: 'b', kind: 'band', material: 'Maple', height: 510, qty: 5 },
  ];
  const result = allocateBands(parts, stock, 10, 'Oak');
  assert.equal(result.assigned.length, 2);
  assert.equal(result.missing.length, 1);
  assert.equal(result.pieces[0].remaining, 10);
  assert.equal(stock[0].height, 650);
});
test('supplier prices parse as a single set with quote handling and atomic validation', () => {
  assert.equal(parseCatalog('sku,name,pack_qty,pack_price\nHB,"Hinge, right",10,30')[0].name, 'Hinge, right');
  assert.equal(parseCatalog('sku;name;pack_qty;pack_price\na;a;4;18,5')[0].packPrice, 18.5);
  assert.throws(() => parseCatalog('sku\na'), /column/);
  assert.throws(() => parseCatalog('sku,name,pack_qty,pack_price\na,hinge,0,5'), /row 2/);
});
test('job rates use sheet area, trim allowance, reel length and discounted pack price', () => {
  const cost = costJob({
    parts: [panel],
    hardware: [
      { name: 'Handle', sku: 'H', qty: 2 },
      { name: 'Unpriced', sku: 'U', qty: 1 },
    ],
    stock: [
      { kind: 'sheet', material: 'Birch', width: 1000, height: 1000, price: 80 },
      { kind: 'band', material: 'Oak', height: 10000, price: 20 },
    ],
    catalog: [{ name: 'Handle', sku: 'H', packQty: 10, packPrice: 100, discount: 10 }],
    terms: { waste: 10 },
  });
  assert.equal(cost.subtotal, 28.8);
  assert.equal(cost.missing.length, 1);
  const proposal = makeProposal(
    'Kitchen',
    cost,
    [
      {
        name: 'A',
        markup: 25,
        labor: 10,
        tax: 20,
        discountType: 'fixed',
        discount: 4.6,
        extras: [{ name: 'Delivery', amount: 5 }],
      },
    ],
    { client: 'Jo' },
    { advance: 25 },
  );
  assert.equal(proposal.options[0].total, 48);
  assert.equal(proposal.options[0].deposit, 12);
  assert.ok(proposal.incomplete);
  assert.equal(proposal.options[0].balance, 36);
});
test('designer hardware feeds cost and customer snapshot excludes purchase records', () => {
  const module = { ...makeModule('base'), supplier: 'Private supplier' },
    project = { name: 'Kitchen', modules: [module], private: 'secret' };
  const bom = buildProject(project);
  const hardware = bom.hardware[0];
  const job = costJob({ ...bom, catalog: [{ ...hardware, packQty: 1, packPrice: 2 }], terms: baseTerms });
  const h = job.rows.find((h) => h.key === hardware.sku);
  assert.equal(
    h.total,
    2 * bom.hardware.filter((a) => a.sku === hardware.sku).reduce((s, a) => s + a.qty, 0),
  );
  const doc = makeProposal(project.name, job, [defaultOption(baseTerms)], {}, baseTerms);
  const snap = customerSnapshot(project, doc);
  assert.equal(snap.modules[0].supplier, undefined);
  assert.equal(snap.private, undefined);
  assert.equal(documentHtml({ ...doc, name: '<script>' }).includes('<script>'), false);
});
import { decodeProject, decodeWorkspace, backupWorkspace } from '../public/ops-backup.js';
test('portable backups round-trip editable projects and stock without link tokens', () => {
  const m = makeModule('base'),
    project = {
      id: 'p',
      name: 'Bench',
      parts: [panel],
      modules: [m],
      offer: { options: [defaultOption(baseTerms)], share: { token: 'private' } },
    };
  const data = backupWorkspace({
    projects: [project],
    activeId: 'p',
    stock: [
      { id: 'S1', kind: 'sheet', name: 'Birch', width: 2440, height: 1220, thickness: 18, qty: 4, price: 82 },
    ],
    terms: baseTerms,
    cabinetPresets: [{ id: 'one', name: 'A', module: m }],
  });
  assert.equal(data.projects[0].offer.share, undefined);
  const recovered = decodeWorkspace(JSON.stringify(data));
  assert.equal(recovered.activeId, 'p');
  assert.equal(recovered.stock[0].qty, 4);
  assert.equal(recovered.cabinetPresets[0].name, 'A');
  assert.notEqual(decodeProject(JSON.stringify(project)).id, 'p');
});
test('invalid imports fail before mutating the workspace', () => {
  const invalid = { name: 'Test', parts: [{ ...panel, qty: 'Infinity' }] };
  assert.throws(() => decodeProject(JSON.stringify(invalid)), /part/);
  assert.throws(() => decodeProject('{"name":"X","parts":[],"__proto__":{}}'), /property/);
  assert.throws(
    () =>
      decodeProject(
        JSON.stringify({ name: 'Bad', modules: [{ ...makeModule('base'), cells: { 0: { shelves: 9e8 } } }] }),
      ),
    /section/,
  );
});
test('workspace backups preserve older jobs beyond the optimizer capacity', () => {
  const oversized = {
    id: 'oversized',
    name: 'Workshop',
    parts: [500, 500, 1].map((qty, i) => ({ ...panel, id: 'part-' + i, qty })),
    modules: [],
  };
  const other = { id: 'other', name: 'Other job', parts: [], modules: [] };
  const workspace = {
    projects: [oversized, other],
    activeId: other.id,
    snapshots: {
      oversized: [{ id: 'revision', at: '2026-12-15T00:00:00Z', project: oversized }],
    },
  };
  const restored = decodeWorkspace(JSON.stringify(backupWorkspace(workspace)));
  assert.equal(restored.activeId, other.id);
  assert.deepEqual(restored.projects.map((p) => p.id), [oversized.id, other.id]);
  assert.deepEqual(restored.projects[0].parts.map((p) => p.qty), [500, 500, 1]);
  assert.deepEqual(restored.snapshots.oversized[0].project.parts, restored.projects[0].parts);
  assert.deepEqual(decodeProject(JSON.stringify(oversized)).parts, restored.projects[0].parts);
});
import { purchaseCost } from '../public/ops-model.js';
test('whole-sheet and whole-roll pricing uses actual nesting and flags unmatched sheets', () => {
  const base = {
    rows: [{ name: 'Oak', key: 'Oak', category: 'Band', quantity: 15, unit: 'm', rate: 0.1, total: 1.5 }],
  };
  const sheet = { material: 'Birch', width: 1220, height: 2440 };
  const cost = purchaseCost(
    base,
    { sheets: [sheet, sheet, { ...sheet, width: 200 }], unplaced: [], invalid: [] },
    [
      { kind: 'sheet', name: 'Birch', width: 1220, height: 2440, price: 70 },
      { kind: 'band', name: 'Oak', height: 10000, price: 10 },
    ],
  );
  assert.equal(cost.subtotal, 160);
  assert.equal(cost.missing.length, 1);
});
