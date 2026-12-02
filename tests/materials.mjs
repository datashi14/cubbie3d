import assert from 'node:assert/strict';
import test from 'node:test';
import {
  materialLibrary,
  saveCustomMaterial,
  checkedCustomMaterials,
  applyMaterialToModule,
  applyMaterialToSheet,
  addMaterialStock,
} from '../public/materials-model.js';
import { buildProject, makeModule, toCutParts } from '../public/designer/model.js';
import { optimize } from '../public/optimizer.js';
import { backupWorkspace, decodeWorkspace } from '../public/ops-backup.js';
import { costJob } from '../public/ops-model.js';

const custom = () => ({
  ...materialLibrary().find((r) => r.id === 'mdf-3-4'),
  id: 'painted-shop-board',
  name: 'My green MDF',
  nominal: '3/4 in',
  thickness: 18.5,
  width: 2440,
  height: 1220,
  color: '#697a6e',
  band: 'Painted edge',
  price: 57,
});
const cabinet = () =>
  makeModule('bookcase', { id: 'bookcase', width: 900, height: 1800, depth: 360, shelves: 3 });
const project = () => ({
  id: 'project',
  name: 'Bookcase',
  modules: [cabinet()],
  parts: [],
  settings: { kerf: 3, margin: 4 },
});
const fresh = () => ({ projects: [project()], activeId: 'project' });

test('starter stock has independent nominal and measured sizes with no assumed price', () => {
  const rows = materialLibrary();
  assert.equal(rows.find((r) => r.id === 'birch-3-4').thickness, 18);
  assert.equal(rows.find((r) => r.id === 'mdf-3-4').thickness, 19.05);
  assert.equal(rows.find((r) => r.id === 'birch-3-4').nominal, '3/4 in');
  assert.ok(rows.every((r) => r.price === null));
  assert.ok(rows.find((r) => r.id === 'oak-board').height < 200);
});

test('custom library supports copy and edit, validating identifiers, dimensions and USD prices', () => {
  const s = fresh(),
    recipe = custom();
  saveCustomMaterial(s, recipe);
  assert.deepEqual(materialLibrary(s)[0], recipe);
  saveCustomMaterial(s, { ...recipe, thickness: 18.7 });
  assert.equal(s.customMaterials.length, 1);
  assert.equal(s.customMaterials[0].thickness, 18.7);
  const before = structuredClone(s.customMaterials);
  for (const invalid of [
    { ...recipe, id: 'other', name: recipe.name.toUpperCase() },
    { ...recipe, id: 'birch-3-4' },
    { ...recipe, name: 'BIrch plywood' },
    { ...recipe, color: 'red' },
    { ...recipe, price: -1 },
    { ...recipe, thickness: 0 },
    { ...recipe, width: NaN },
    { ...recipe, family: '' },
  ])
    assert.throws(() => saveCustomMaterial(s, invalid));
  assert.deepEqual(s.customMaterials, before);
  assert.throws(() => checkedCustomMaterials([{ ...recipe, id: '' }]));
});

test('the design uses measured thickness, edge band, rendering colors and grain in generated pieces', () => {
  const p = project(),
    row = custom();
  const initial = buildProject(p),
    initialShelf = initial.parts.find((x) => x.key.startsWith('sh'));
  applyMaterialToModule(p, 'bookcase', 'case', row);
  const rebuilt = buildProject(p),
    shelf = rebuilt.parts.find((x) => x.key === initialShelf.key);
  assert.ok(shelf.width < initialShelf.width);
  assert.equal(shelf.thickness, 18.5);
  assert.ok(rebuilt.modules[0].solids.some((x) => x.color === row.color));
  const cut = toCutParts(rebuilt).find((x) => x.id === shelf.id);
  assert.equal(cut.material, row.name);
  assert.equal(cut.thickness, 18.5);
  assert.equal(cut.band, row.band);
  assert.equal(cut.rotate, true);
  const backing = {
    ...materialLibrary().find((r) => r.id === 'hardboard'),
    grain: 'length',
    color: '#556677',
  };
  applyMaterialToModule(p, 'bookcase', 'back', backing);
  const after = buildProject(p);
  const back = after.parts.find((x) => x.key === 'back');
  assert.equal(back.thickness, 3.175);
  assert.equal(back.rotate, false);
  assert.ok(after.modules[0].solids.some((x) => x.color === backing.color));
  const before = structuredClone(p);
  assert.throws(() => applyMaterialToModule(p, 'bookcase', 'case', backing));
  assert.deepEqual(p, before);
  const thinPanel = { modules: [makeModule('custom', { id: 'custom', components: [] })] };
  applyMaterialToModule(thinPanel, 'custom', 'case', backing);
  assert.equal(thinPanel.modules[0].thickness, 3.175);
  const table = { modules: [makeModule('diningTable', { id: 'table' })] };
  applyMaterialToModule(table, 'table', 'case', row);
  assert.equal(buildProject(table).parts.find((x) => x.key === 'surface').thickness, row.thickness);
  assert.throws(() => applyMaterialToModule(table, 'table', 'back', backing));
});

test('physical blank, inventory matching and USD estimates agree on a custom material', () => {
  const s = fresh(),
    p = s.projects[0],
    recipe = custom();
  applyMaterialToSheet(p, recipe);
  assert.deepEqual(p.settings, {
    kerf: 3,
    margin: 4,
    material: recipe.name,
    width: 2440,
    height: 1220,
    thickness: 18.5,
    grain: 'none',
    band: recipe.band,
  });
  const stock = addMaterialStock(s, recipe, 2);
  assert.equal(stock.price, 57);
  assert.equal(s.terms.currency, 'USD');
  assert.equal(stock.qty, 2);
  const piece = {
    id: 'p1',
    name: 'Side',
    width: 1000,
    height: 610,
    qty: 1,
    material: recipe.name,
    thickness: recipe.thickness,
  };
  const plan = optimize([piece], { ...p.settings, useStock: true }, s.stock);
  assert.equal(plan.sheets[0].stockId, stock.id);
  const cost = costJob({ parts: [piece], stock: s.stock, terms: s.terms, settings: p.settings });
  assert.equal(cost.missing.length, 0);
  assert.equal(cost.subtotal, 11.68);
  assert.equal(cost.currency, 'USD');
  assert.throws(() => addMaterialStock(s, recipe, 1.5, 0));
  addMaterialStock(s, recipe, 1, null);
  assert.equal(s.stock[1].price, null);
  const legacy = { ...fresh(), stock: [stock], terms: { currency: 'EUR' } };
  assert.throws(() => addMaterialStock(legacy, recipe, 1), /Convert/);
});

test('workspace backups round-trip custom materials and assemblies and still open old backups', () => {
  const s = fresh(),
    recipe = custom();
  s.assemblyPresets = [{ id: 'kitchen', name: 'My kitchen', modules: [cabinet()] }];
  saveCustomMaterial(s, recipe);
  const backup = backupWorkspace(s);
  const decoded = decodeWorkspace(JSON.stringify(backup));
  assert.deepEqual(decoded.customMaterials, [recipe]);
  assert.deepEqual(decoded.assemblyPresets, s.assemblyPresets);
  decoded.assemblyPresets[0].modules[0].height = 123;
  assert.equal(s.assemblyPresets[0].modules[0].height, 1800);
  const wrong = { ...backup, customMaterials: [recipe, recipe] };
  assert.throws(() => decodeWorkspace(JSON.stringify(wrong)), /unique/);
  for (const presets of [
    [{ id: 'empty', name: 'Empty', modules: [] }],
    [s.assemblyPresets[0], s.assemblyPresets[0]],
    [{ id: 'one', name: 'Two', modules: [cabinet(), cabinet()] }],
  ])
    assert.throws(() => decodeWorkspace(JSON.stringify({ ...backup, assemblyPresets: presets })));
  delete backup.customMaterials;
  delete backup.assemblyPresets;
  const old = decodeWorkspace(JSON.stringify(backup));
  assert.deepEqual(old.customMaterials, []);
  assert.deepEqual(old.assemblyPresets, []);
});
