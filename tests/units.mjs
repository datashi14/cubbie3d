import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLength,
  formatLength,
  lengthWithUnit,
  readLengthInput,
  lengthInput,
  setUnits,
  getUnits,
  distanceValue,
  distanceUnit,
  areaWithUnit,
} from '../public/units.js';
import { optimize } from '../public/optimizer.js';
import { drawSheet } from '../public/planner.js';

test('fractional, mixed, decimal and explicitly dimensioned entries convert to canonical mm', () => {
  for (const entry of ['3/4', '.75', '0.75', '¾', '3/4″', '3/4 in', '3/4 inch', '3/4 inches']) {
    assert.equal(parseLength(entry, 'in'), 19.05, entry);
  }
  for (const entry of ['24 3/4', '24¾', '24-3/4', '24 3 / 4', '24.75']) {
    assert.equal(parseLength(entry, 'in'), 628.65, entry);
  }
  assert.equal(parseLength('18 millimetres', 'in'), 18);
  assert.equal(parseLength('1/8"', 'mm'), 3.175);
  assert.equal(parseLength('−2 1/4 in', 'mm'), -57.15);
  assert.equal(parseLength('1/2', 'mm'), 0.5);
  for (const entry of ['', '1/0', '0/0', '∞', '3+4', '5foo', '8x10', '1 1/2 3', '1 in mm']) {
    assert.throws(() => parseLength(entry, 'in'), undefined, entry);
  }
});

test('formatting preserves real tape marks and re-opening an unedited metric measurement is lossless', () => {
  assert.equal(formatLength(19.05, 'in'), '3/4');
  assert.equal(formatLength(-628.65, 'in'), '-24 3/4');
  assert.equal(formatLength(18, 'in'), '0.70866');
  for (let n = -256; n <= 256; n++) {
    const mm = parseLength(n + '/64', 'in');
    assert.equal(parseLength(formatLength(mm, 'in'), 'in'), mm);
  }
  const stored = 18.7321875;
  const value = formatLength(stored, 'in');
  const input = {
    value,
    defaultValue: value,
    required: true,
    dataset: { mm: String(stored), length: 'in', minMm: '1', maxMm: '30' },
  };
  assert.equal(readLengthInput(input), stored);
  assert.equal(readLengthInput({ ...input, value: '3/4' }), 19.05);
  assert.throws(() => readLengthInput({ ...input, value: '1/128' }), /at least/);
  assert.throws(() => readLengthInput({ ...input, value: '12' }), /at most/);
  assert.equal(readLengthInput({ ...input, value: '', required: false }), '');
});

test('switching display units updates plan labels, dimensions and totals without changing part geometry', () => {
  const rows = [
    {
      id: 'a',
      name: 'Shelf',
      width: 628.65,
      height: 304.8,
      thickness: 19.05,
      qty: 1,
      rotate: false,
      edges: [true, false, false, false],
    },
  ];
  const plan = optimize(rows, { width: 2438.4, height: 1219.2, margin: 0, kerf: 3.175 });
  const before = structuredClone(plan);
  try {
    setUnits('in');
    assert.equal(getUnits(), 'in');
    assert.equal(lengthWithUnit(19.05), '3/4 in');
    assert.equal(distanceValue(3657.6), 12);
    assert.equal(distanceUnit(), 'ft');
    assert.equal(areaWithUnit(0.09290304), '1.00 ft²');
    assert.match(lengthInput('width', 628.65, { min: 1 }), /value="24 3\/4"/);
    const drawing = drawSheet(plan.sheets[0], rows);
    assert.match(drawing, /Shelf · 24 3\/4 × 12 in/);
    assert.match(drawing, />96 in<\/text>/);
    setUnits('mm');
    assert.match(drawSheet(plan.sheets[0], rows), /Shelf · 628.65 × 304.8 mm/);
    assert.deepEqual(plan, before);
  } finally {
    setUnits('mm');
  }
});

test('three identical cut widths exactly fill inch stock without a phantom fourth cut or sheet', () => {
  const width = parseLength('20 3/64', 'in');
  const sheet = parseLength('60 9/64', 'in');
  const plan = optimize([{ id: 'a', name: 'Shelf', width, height: 304.8, qty: 3, rotate: false }], {
    width: sheet,
    height: 304.8,
    margin: 0,
    kerf: 0,
  });
  assert.equal(plan.placed, 3);
  assert.equal(plan.sheets.length, 1);
  assert.equal(plan.cutLength, 609.6);
  assert.equal(plan.sheets[0].offcuts.length, 0);
});

test('drilling, stone and elevation annotations follow the shop unit while physical templates retain scale', async () => {
  const { drillingHtml, stoneHtml, elevationSvg, routerFile } = await import(
    '../public/designer/documents.js'
  );
  const { buildProject, makeModule } = await import('../public/designer/model.js');
  const job = {
    name: 'Shop',
    modules: [
      makeModule('base', {
        id: 'a',
        width: 609.6,
        height: 762,
        depth: 609.6,
        thickness: 19.05,
        cutPrecision: 'exact',
        worktop: 'stone',
        overhang: 0,
        appliance: 'Sink',
        cutout: { x: 25.4, z: 50.8, width: 254, depth: 254 },
      }),
    ],
  };
  const design = buildProject(job);
  const panel = { name: 'A', width: 304.8, height: 762, notch: { width: 25.4, height: 25.4 } };
  const router = routerFile(panel, 'svg', 101.6);
  try {
    setUnits('in');
    assert.match(drillingHtml(job, design), /24 × 30 × 24 in/);
    assert.match(stoneHtml(job, design), /Cutout X 1 \/ Z 2 · 10 × 10 in/);
    assert.match(elevationSvg(job, design), />24 × 30<\/text>/);
    assert.equal(routerFile(panel, 'svg', 101.6), router);
    assert.match(router, /width="101.6mm" height="762mm"/);
  } finally {
    setUnits('mm');
  }
});

test('rotated joined laminate and stone blanks retain fractional cabinet widths and local cutout datums', async () => {
  const { buildProject, makeModule, toCutParts } = await import('../public/designer/model.js');
  const inch = (text) => parseLength(text, 'in');
  const firstWidth = inch('24 1/16');
  const offset = inch('4 5/64');
  const cut = { x: offset, z: inch('2 3/8'), width: inch('13 1/8'), depth: inch('14 1/8') };
  for (const worktop of ['laminate', 'stone']) {
    const m = { angle: 90, x: 50, width: firstWidth, worktop, overhang: 0, appliance: 'Sink', cutout: cut };
    const project = {
      name: 'Sink run',
      room: { continuousRuns: true },
      modules: [
        makeModule('base', { ...m, id: 'a', z: 0 }),
        makeModule('base', { ...m, id: 'b', z: firstWidth, width: inch('20 3/32') }),
      ],
    };
    const built = buildProject(project);
    const blank = [...built.parts, ...built.bought].find((row) => row.cutouts?.length === 2);
    assert.equal(blank.width, inch('44 5/32'));
    assert.equal(blank.cutouts[1].x, inch('28 9/64'));
    assert.equal(blank.cutouts[1].z, cut.z);
    if (worktop === 'laminate')
      assert.equal(toCutParts(built).find((p) => p.id === blank.id).width, blank.width);
  }
});

test('fractional shelf stock preserves bore centers, drawer-profile notches, and furniture blanks', async () => {
  const { buildModule, makeModule } = await import('../public/designer/model.js');
  const { routerFile } = await import('../public/designer/documents.js');
  const inch = (text) => parseLength(text, 'in');
  const drawer = buildModule(
    makeModule('drawers', {
      thickness: inch('3/4'),
      height: inch('34 1/16'),
      legHeight: 100,
      drawers: 2,
      handle: 'gola',
    }),
  );
  const bottom = drawer.panels.find((p) => p.key === 'floor');
  assert.equal(bottom.holes.find((h) => h.face === 'left edge').x, inch('3/8'));
  const side = drawer.panels.find((p) => p.key === 'l');
  const halfHeight = (inch('34 1/16') - 100) / 2;
  const lower = halfHeight - 22;
  assert.equal(side.notches[1].bottom, lower);
  assert.ok(routerFile(side, 'dxf').includes('\r\n20\r\n' + lower + '\r\n'));
  const table = buildModule(
    makeModule('diningTable', {
      width: inch('24 1/128'),
      thickness: inch('3/4'),
      legInset: inch('1/4'),
    }),
  );
  assert.equal(table.panels.find((p) => p.key === 'apron-Rear').width, inch('20 65/128'));
});

test('repeatable fractional cuts use available edging and matching inventory without weakening thickness checks', async () => {
  const { allocateBands, keepable } = await import('../public/ops-model.js');
  const inch = (text) => parseLength(text, 'in');
  const edge = inch('10 3/64');
  const rows = [
    {
      name: 'A',
      width: edge,
      height: 100,
      qty: 3,
      rotate: false,
      thickness: 19.05,
      material: 'Maple',
      edges: [true, false, false, false],
    },
  ];
  const band = allocateBands(rows, [{ id: 'r', kind: 'band', height: inch('30 9/64'), qty: 1 }], 0);
  assert.equal(band.missing.length, 0);
  assert.equal(band.pieces[0].remaining, 0);
  const stock = {
    id: 's',
    kind: 'sheet',
    material: 'Maple',
    width: 2000,
    height: 100,
    qty: 1,
    thickness: 0.75 * 25.4,
  };
  const setup = { useStock: true, kerf: 0, margin: 0 };
  assert.equal(optimize(rows, setup, [stock]).placed, 3);
  assert.equal(optimize(rows, setup, [{ ...stock, thickness: 18 }]).placed, 0);
  assert.equal(keepable({ width: 200.2 - 200, height: 100 }, { width: 0.2, length: 100 }), true);
});

test('precisely touching cabinets fit the room without a spurious overlap warning', async () => {
  const { buildProject, makeModule } = await import('../public/designer/model.js');
  const a = makeModule('base', { id: 'a', x: 0.396875, width: 609.996875 });
  const b = makeModule('base', { id: 'b', x: 610.39375 });
  const warnings = (modules, width) =>
    buildProject({ modules, room: { width } })
      .warnings.map((w) => w.text)
      .join('\n');
  assert.doesNotMatch(warnings([a], 610.39375), /beyond room envelope/);
  assert.doesNotMatch(warnings([a, b], 2000), /overlaps/);
  assert.match(warnings([a, { ...b, x: b.x - 0.01 }], 2000), /overlaps/);
});
