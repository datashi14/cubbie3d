import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeModule,
  presets,
  buildModule,
  buildProject,
  footprint,
  worldPoint,
  toCutParts,
} from '../public/designer/model.js';
import { optimize } from '../public/optimizer.js';
import { plateSag } from '../public/designer/sag.js';
import {
  drillingHtml,
  stoneHtml,
  routerFile,
  elevationSvg,
  drillGroups,
} from '../public/designer/documents.js';
const item = (type, opts) => makeModule(type, { id: 'test', ...opts });
test('every cabinet preset generates positive dimensions, unique IDs and matching physical panels', () => {
  for (const type of Object.keys(presets)) {
    const model = buildModule(item(type, {}));
    const ids = new Set();
    for (const p of model.panels) {
      assert.ok(Number.isFinite(p.width) && p.width > 0);
      assert.ok(Number.isFinite(p.height) && p.height > 0);
      assert.ok(!ids.has(p.id));
      ids.add(p.id);
      assert.ok(model.solids.some((s) => s.panelId === p.id));
      assert.equal(p.edges.length, 4);
    }
  }
});
test('rotations keep the rotated footprint at its declared room offset', () => {
  for (const angle of [0, 90, 180, 270]) {
    const m = item('base', { angle, x: 25, z: 120 });
    const box = footprint(m);
    const pts = [
      [0, 0, 0],
      [0, 0, m.depth],
      [m.width, 0, 0],
      [m.width, 0, m.depth],
    ].map((p) => worldPoint(m, p));
    assert.equal(Math.min(...pts.map((p) => p[0])), 25);
    assert.equal(Math.max(...pts.map((p) => p[0])), 25 + box.width);
    assert.equal(Math.min(...pts.map((p) => p[2])), 120);
    assert.equal(Math.max(...pts.map((p) => p[2])), 120 + box.depth);
  }
});
test('sheet grain follows vertical panels, keeping visible-edge labels attached', () => {
  const m = item('bookcase', {
    height: 1500,
    partSettings: { l: { edges: [true, false, true, false], band: 'Beech' } },
  });
  const d = buildProject({ modules: [m] }),
    side = d.parts.find((p) => p.key === 'l'),
    cut = toCutParts(d).find((p) => p.id === side.id);
  assert.equal(cut.width, 1500);
  assert.equal(cut.height, side.width);
  assert.deepEqual(cut.edges, [false, true, false, true]);
  assert.equal(cut.band, 'Beech');
  assert.equal(side.height, 1500);
});
test('joinery cards distinguish edge pilots from face bores and custom paint transfers to cut rows', () => {
  const m = item('base', { joint: 'cam', paintRAL: '9010', sheen: 'Satin' }),
    d = buildProject({ modules: [m] });
  assert.ok(d.parts.find((p) => p.key === 'floor').holes.some((h) => h.face === 'left edge'));
  assert.ok(d.parts.find((p) => p.key === 'l').holes.some((h) => h.kind === 'Hinge plate'));
  const door = d.parts.find((p) => p.key === 'door0');
  assert.equal(door.holes.filter((h) => h.kind === 'Concealed hinge cup').length, 2);
  assert.deepEqual(toCutParts(d).find((p) => p.id === door.id).paint, { ral: '9010', sheen: 'Satin' });
});
test('stone supplier slabs omit saw parts and preserve worktop openings and SVG escapes', () => {
  const m = item('island', { worktop: 'stone', appliance: 'Sink', splash: 200, name: '<sink>' });
  const d = buildProject({ modules: [m] });
  assert.equal(d.bought.filter((x) => x.material === 'Stone').length, 4);
  assert.ok(!d.parts.some((p) => p.key === 'wt'));
  assert.match(stoneHtml({ name: '<proj>' }, d), /&lt;sink&gt;/);
  assert.match(stoneHtml({ name: '<proj>' }, d), /Cutout X/);
  assert.match(elevationSvg({ name: 'x' }, d, 0, '<mark>'), /&lt;mark&gt;/);
});
test('preserving the shop datum applies machining offsets to actual solids', () => {
  const m = item('base', {
    partSettings: {
      l: { widthOffset: 24, heightOffset: -12, material: 'Maple', edges: [true, true, false, false] },
    },
  });
  const d = buildModule(m),
    l = d.panels.find((p) => p.key === 'l'),
    s = d.solids.find((s) => s.panelId === l.id);
  assert.equal(s.d, l.width);
  assert.equal(s.h, l.height);
  assert.equal(l.material, 'Maple');
  assert.ok(l.ops.some((o) => o.kind === 'Edited face'));
});
test('drilling packet groups identical panels without merging opposite sides', () => {
  const p = { name: 'Test', modules: [item('base', { id: 'a' }), item('base', { id: 'b', x: 600 })] },
    d = buildProject(p);
  const g = drillGroups(d.parts);
  assert.ok(g.length < d.parts.length);
  assert.equal(g.find((row) => row.p.key === 'l').instances.length, 2);
  assert.equal(g.find((row) => row.p.key === 'r').instances.length, 2);
  assert.match(drillingHtml(p, d, { lang: 'pt' }), /Fichas de furação/);
});
test('intermediate handleless notches generate distinct enclosed SVG and DXF templates', () => {
  const m = buildModule(item('drawers', { handle: 'gola' })),
    p = m.panels.find((x) => x.key === 'l');
  assert.equal(p.notches.length, 3);
  let dxf = routerFile(p, 'dxf');
  assert.ok(dxf.match(/\r\nLINE\r\n/g).length >= 12);
  assert.match(dxf, /AC1009/);
  assert.match(routerFile(p), /100mm/);
});
test('two-way grillage responds to load, supports, stiffness and long-term multiplier', () => {
  const opts = { load: 50, pins: true },
    base = plateSag(1100, 350, 18, opts);
  assert.ok(base > 0 && Number.isFinite(base));
  assert.ok(plateSag(1100, 350, 18, { ...opts, centre: true }) < base * 0.25);
  assert.ok(plateSag(1100, 350, 18, { ...opts, load: 0 }) < base);
  assert.ok(plateSag(1100, 350, 18, { ...opts, lamination: 5.5 }) < base);
  assert.ok(Math.abs(plateSag(1100, 350, 18, { ...opts, creep: 2 }) - 2 * base) < 0.2);
});
test('manufacturer-specific cut equations generate selected 16 mm bottoms and backs', () => {
  for (const runner of ['Blum MERIVOBOX K', 'Emuca Vertex H131', 'Emuca Vertex Push H131']) {
    const m = buildModule(item('drawers', { runner })),
      b = m.panels.find((p) => p.key === 'db0-0'),
      back = m.panels.find((p) => p.key === 'de0-0B');
    const blum = runner.startsWith('Blum');
    assert.equal(b.width, 564 - (blum ? 51 : 19));
    assert.equal(back.width, 564 - (blum ? 51 : 42));
    assert.equal(back.height, blum ? 121 : 101);
    assert.equal(b.thickness, 16);
    assert.ok(m.hardware.some((h) => h.name.includes('kit')));
    assert.ok(!m.panels.some((p) => p.key === 'ds0-0L'));
  }
});
test('detects collision between cabinets and fixed room columns', () => {
  const a = item('base', { id: 'a' }),
    b = item('base', { id: 'b', x: 500 });
  const d = buildProject({
    modules: [a, b],
    room: {
      features: [{ kind: 'Column', wall: 'back', at: 0, sill: 0, width: 200, depth: 200, height: 2000 }],
    },
  });
  assert.ok(d.warnings.some((v) => v.text.includes('overlaps')));
  assert.ok(d.warnings.some((v) => v.text.includes('column')));
});
test('room level and section changes preserve project inputs and produce hardware by column', () => {
  const m = item('wardrobe', {
    sections: 2,
    rail: false,
    cells: { 1: { shelves: 1, drawers: 0, rail: true } },
  });
  const p = { room: { height: 1800 }, modules: [m] },
    before = JSON.stringify(p),
    d = buildProject(p);
  assert.ok(d.warnings.some((w) => w.text.includes('envelope')));
  assert.ok(d.hardware.some((h) => h.sku === 'RAIL'));
  assert.equal(JSON.stringify(p), before);
});
// 2026-12-02 · fabrication acceptance: lengths, stock limits, seams and datums.
test('continuous blanks split at supported joints within the chosen stock length', () => {
  const modules = Array.from({ length: 4 }, (_, i) => item('base', { id: String(i), x: i * 600 }));
  const d = buildProject({ modules, room: { continuousRuns: true, worktopBlank: 1300, plinthBlank: 1900 } }),
    tops = d.parts.filter((p) => p.key.startsWith('run-wt')),
    plinths = d.parts.filter((p) => p.key.startsWith('run-pl'));
  assert.deepEqual(
    tops.map((p) => p.width),
    [1200, 1200],
  );
  assert.deepEqual(
    plinths.map((p) => p.width),
    [1800, 600],
  );
  assert.deepEqual(
    tops.map((p) => p.moduleIds),
    [
      ['0', '1'],
      ['2', '3'],
    ],
  );
  assert.ok(!d.parts.some((p) => p.key === 'wt'));
  assert.equal(d.modules.flatMap((m) => m.solids).filter((s) => s.kind === 'top').length, 2);
  const separate = buildProject({ modules });
  assert.equal(separate.parts.filter((p) => p.key === 'wt').length, 4);
});
test('stone cutout datums span all contributing cabinets and skip the cut list', () => {
  const modules = [
    item('sink', { id: 'a', width: 600, worktop: 'stone', cutout: { x: 50, z: 75, width: 400, depth: 360 } }),
    item('base', {
      id: 'b',
      x: 600,
      worktop: 'stone',
      appliance: 'Hob',
      cutout: { x: 101, z: 86, width: 390, depth: 430 },
    }),
  ];
  const p = { name: 'Run', modules, room: { continuousRuns: true, stoneBlank: 2400 } },
    d = buildProject(p),
    slab = d.bought.find((x) => x.category === 'Stone');
  assert.equal(slab.width, 1200);
  assert.deepEqual(
    slab.cutouts.map((c) => c.x),
    [50, 701],
  );
  assert.equal(d.bought.filter((b) => b.category === 'Stone').length, 1);
  assert.match(stoneHtml(p, d), /Cutout X 701/);
  assert.ok(!toCutParts(d).some((p) => p.material === 'Stone'));
});
test('continuous stone runs join unequal cabinets and keep cutout datums at every quarter turn', () => {
  for (const [angle, axis, reverse] of [
    [0, 'x', false], [90, 'z', false], [180, 'x', true], [270, 'z', true],
  ]) {
    const stone = (gap) => {
      const modules = [
        item('sink', { id: 'a', angle, width: 600, worktop: 'stone', [axis]: reverse ? 900 + gap : 0 }),
        item('base', {
          id: 'b', angle, width: 900, worktop: 'stone', [axis]: reverse ? 0 : 600 + gap, appliance: 'Hob',
          cutout: { x: 110, z: 86, width: 390, depth: 430 },
        }),
      ];
      return buildProject({ modules, room: { continuousRuns: true } }).bought.filter(
        (part) => part.category === 'Stone',
      );
    };
    const slabs = stone(0);
    assert.equal(slabs.length, 1, String(angle));
    assert.equal(slabs[0].width, 1500);
    assert.deepEqual(slabs[0].cutouts.map((c) => [c.moduleId, c.x]), [['a', 90], ['b', 710]]);
    assert.deepEqual(stone(300).map((slab) => slab.width), [600, 900]);
  }
});
test('a hood, material change, offset footprint or room column breaks the run', () => {
  const m = [
    item('wall', { id: 'a', x: 0, width: 600, pelmet: 60 }),
    item('hood', { id: 'b', x: 600, pelmet: 60 }),
    item('wall', { id: 'c', x: 1200, width: 600, pelmet: 60 }),
  ];
  const d = buildProject({ modules: m, room: { continuousRuns: true } });
  assert.equal(d.parts.filter((p) => p.key === 'pel').length, 2);
  const bases = Array.from({ length: 3 }, (_, i) => item('base', { id: String(i), x: i * 600 }));
  const blocked = buildProject({
    modules: bases,
    room: {
      continuousRuns: true,
      features: [{ kind: 'Column', wall: 'back', at: 650, width: 150, sill: 0, height: 2200, depth: 100 }],
    },
  });
  assert.equal(blocked.parts.filter((p) => p.key === 'wt').length, 3);
  const shifted = buildProject({
    modules: bases.map((m, i) => ({ ...m, z: i === 1 ? 30 : 0 })),
    room: { continuousRuns: true },
  });
  assert.equal(shifted.parts.filter((p) => p.key === 'wt').length, 3);
  const decors = buildProject({
    modules: bases.map((m, i) =>
      i === 1 ? { ...m, partSettings: { wt: { material: 'Other surface' } } } : m,
    ),
    room: { continuousRuns: true },
  });
  assert.equal(decors.parts.filter((p) => p.key === 'wt').length, 3);
});
test('narrow blank limit keeps a cutout intact or reports the overlength segment', () => {
  const m = item('sink', {
    id: 'a',
    width: 1000,
    worktop: 'stone',
    cutout: { x: 200, z: 80, width: 650, depth: 350 },
  });
  const d = buildProject({ modules: [m], room: { continuousRuns: true, stoneBlank: 500 } }),
    slabs = d.bought.filter((b) => b.category === 'Stone');
  assert.deepEqual(
    slabs.map((b) => b.width),
    [200, 650, 150],
  );
  assert.equal(slabs[1].cutout.x, 0);
  assert.equal(slabs[1].cutout.width, 650);
  assert.ok(d.warnings.some((w) => w.text.includes('longer than 500')));
  assert.equal(
    slabs.reduce((n, s) => n + s.width, 0),
    1000,
  );
});
test('panel paint can override a carcass, clear a front, or inherit the cabinet finish', () => {
  const m = item('base', {
    doors: 2,
    paintRAL: '9010',
    sheen: 'Satin',
    partSettings: { l: { paintRAL: '3003', sheen: 'Gloss' }, door0: { paintRAL: '' } },
  });
  const d = buildModule(m);
  assert.deepEqual(d.panels.find((p) => p.key === 'l').paint, { ral: '3003', sheen: 'Gloss' });
  assert.equal(d.panels.find((p) => p.key === 'door0').paint, undefined);
  assert.deepEqual(d.panels.find((p) => p.key === 'door1').paint, { ral: '9010', sheen: 'Satin' });
});
test('Simplex H88 uses the shared width allowance and back-on-bottom height', () => {
  const d = buildModule(item('drawers', { runner: 'Emuca Simplex H88' }));
  const bp = d.panels.find((p) => p.key === 'db0-0'),
    back = d.panels.find((p) => p.key === 'de0-0B');
  assert.deepEqual([bp.width, bp.height, back.width, back.height], [550, 470, 550, 63]);
});

test('tall pull-out pantry produces six real boxes, full travel, and a complete shop plan', () => {
  const m = item('drawerPantry', {});
  const result = buildProject({ modules: [m] });
  const { panels, solids, hardware } = result.modules[0];
  assert.equal(panels.filter((p) => p.key.startsWith('df')).length, 6);
  assert.equal(panels.filter((p) => p.key.startsWith('db')).length, 6);
  assert.equal(panels.filter((p) => p.key.startsWith('ds')).length, 12);
  assert.equal(panels.filter((p) => p.key.startsWith('de')).length, 12);
  assert.equal(hardware.filter((h) => h.sku === 'RUN-Side mount-500').length, 6);
  assert.equal(hardware.filter((h) => h.sku.startsWith('HINGE') || h.sku === 'PULL-OUT').length, 0);
  assert.equal(solids.filter((s) => s.motion?.travel === 500).length, 42);
  assert.ok(panels.find((p) => p.key === 'l').holes.some((h) => h.kind === 'Runner pilot'));
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0].text, /Secure this cabinet to the wall/);
  const plan = optimize(toCutParts(result));
  assert.equal(plan.placed, 42);
  assert.equal(plan.unplaced.length, 0);

  const cramped = buildProject({ modules: [{ ...m, angle: 90 }], room: { width: 1000 } });
  assert.match(cramped.warnings.at(-1).text, /strike a room wall/);
  const inset = buildModule({ ...m, inset: true });
  assert.equal(inset.solids.find((s) => s.panelId === m.id + ':df0-0').z + m.thickness, m.depth);
  assert.equal(inset.panels.find((p) => p.key === 'df0-0').width, 568.325);
});

test('door-rack pantry separates the exterior, shelves, door storage and lower pull-outs', () => {
  const m = item('larderStorage', { x: 150 });
  const built = buildProject({ modules: [m] });
  const { panels, solids } = built.modules[0];
  assert.equal(panels.filter((p) => /^door\d/.test(p.key)).length, 2);
  assert.equal(panels.filter((p) => p.key.startsWith('rack-') && p.key.endsWith('base')).length, 8);
  assert.equal(panels.filter((p) => p.key.startsWith('sh')).length, 4);
  const divider = solids.find((s) => s.panelId === m.id + ':pantry-divider-0');
  const trays = solids.filter((s) => s.motion?.pantryDrawer);
  assert.equal(trays.filter((s) => s.panelId?.includes(':df')).length, 3);
  assert.ok(trays.every((s) => s.y + s.h <= divider.y && s.z + s.d < m.depth));
  const rack = solids.find((s) => s.kind === 'rack');
  assert.equal(rack.motion.angle, 105);
  assert.ok(divider.z + divider.d < rack.z);
  assert.equal(solids.filter((s) => s.decorative).length, 8);
  assert.equal(
    buildModule({ ...m, pantryFrontStyle: 'slab', pantryRackCount: 0 }).solids.filter(
      (s) => s.kind === 'rack' || s.decorative,
    ).length,
    0,
  );
  assert.equal(built.warnings.length, 1);
  const plan = optimize(toCutParts(built));
  assert.equal(plan.placed, 67);
  assert.equal(plan.unplaced.length, 0);
});

test('individual pantry dimensions drive shelf cuts, rack geometry and drawer faces independently', () => {
  const m = item('larderStorage', {
    pantryStorage: {
      'sh0-0': { elevation: 935, depth: 374.65 },
      'sh0-1': { elevation: 940 },
      'rack-1-1-base': { elevation: 1200, depth: 100 },
      'df0-0': { elevation: 130, height: 152.4 },
    },
  });
  const { solids, panels, warnings } = buildModule(m);
  assert.deepEqual(
    solids.filter((s) => s.panelId === m.id + ':sh0-0').map((s) => [s.y, s.d]),
    [[935, 374.65]],
  );
  assert.equal(panels.find((p) => p.key === 'sh0-0').height, 374.65);
  assert.equal(panels.find((p) => p.key === 'rack-1-1-base').height, 100);
  assert.equal(solids.find((s) => s.panelId === m.id + ':rack-1-1-lip').y, 1212.7);
  assert.equal(panels.find((p) => p.key === 'df0-0').height, 152.4);
  assert.equal(solids.find((s) => s.panelId === m.id + ':df0-0').y, 130);
  assert.ok(warnings.some((w) => w.text.includes('overlaps another item')));
});

test('an ordinary cabinet can use adjustable Shaker door blanks and concealed drawers', () => {
  const cabinet = item('doubleBase', {
    drawers: 1,
    drawersBehindDoors: true,
    doorStyle: 'shaker',
    doorBorder: 52,
    doorRecess: 3,
  });
  const model = buildModule(cabinet);
  const doors = model.panels.filter((p) => p.key.startsWith('door'));
  assert.equal(doors.length, 2);
  for (const door of doors) {
    assert.equal(door.recessedFace.border, 52);
    assert.equal(door.recessedFace.depth, 3);
    assert.match(door.ops.find((op) => op.kind === 'Recessed front').note, /52 mm border/);
  }
  assert.equal(model.solids.filter((s) => s.decorative).length, 8);
  assert.equal(model.solids.filter((s) => s.motion?.pantryDrawer && s.kind === 'front').length, 1);
  assert.ok(model.panels.some((p) => p.key === 'db0-0'));
  assert.ok(!model.warnings.some((w) => w.text.includes('cover the drawer fronts')));
  assert.equal(
    buildModule({ ...cabinet, doorStyle: 'slab', drawers: 0, shelves: 0 }).solids.filter(
      (s) => s.decorative || s.kind === 'shelf' || s.motion?.pantryDrawer,
    ).length,
    0,
  );
});

test('door-ready cabinet keeps the same trays and mounting positions when doors are added later', () => {
  for (const type of ['openPulloutBase', 'larderStorage']) {
    const m = item(type, { x: 150, doorsDeferred: true });
    const now = buildModule(m);
    const later = buildModule({ ...m, doorsDeferred: false });
    assert.equal(now.solids.filter((s) => s.motion?.hinge !== undefined).length, 0);
    assert.equal(now.hardware.filter((h) => h.sku.startsWith('HINGE')).length, 0);
    assert.ok(now.panels.find((p) => p.key === 'l').ops.some((o) => o.kind === 'Future doors'));
    assert.ok(!now.panels.some((p) => p.holes.some((h) => h.kind === 'Hinge plate')));
    assert.equal(later.panels.filter((p) => p.key.startsWith('door')).length, 2);
    const trayParts = (model) =>
      model.solids
        .filter((s) => s.motion?.pantryDrawer || s.panelId?.includes('pantry-mount'))
        .map((s) => [s.panelId, s.x, s.y, s.z, s.w, s.h, s.d]);
    assert.ok(trayParts(now).length > 5);
    assert.deepEqual(trayParts(now), trayParts(later));
    const cases = (model) =>
      model.panels
        .filter((p) => !p.key.startsWith('door') && !p.key.startsWith('rack-'))
        .map((p) => [p.key, p.width, p.height, p.thickness]);
    assert.deepEqual(cases(now), cases(later));
    assert.deepEqual(
      now.hardware.filter((h) => h.sku.startsWith('RUN')),
      later.hardware.filter((h) => h.sku.startsWith('RUN')),
    );
  }
});

test('tall pantry layouts put pull-out trays in the lower half or throughout the cabinet', () => {
  const m = item('splitPantry', {
    pantryStorage: { 'df0-0': { elevation: 145 }, 'full-df0-0': { elevation: 155 } },
  });
  const fronts = (model) => model.solids.filter((s) => s.kind === 'front' && s.motion?.pantryDrawer);
  const shelves = (model) => model.panels.filter((p) => p.key.startsWith('sh'));
  const split = buildModule(m),
    empty = buildModule({ ...m, pantryLayout: 'open' });
  const full = buildModule({ ...m, pantryLayout: 'drawers', drawers: 6 });
  assert.ok(m.doorsDeferred);
  assert.equal(shelves(split).length, 3);
  assert.equal(shelves(empty).length, 0);
  assert.equal(shelves(full).length, 0);
  assert.deepEqual(
    fronts(split).map((s) => s.y),
    fronts(empty).map((s) => s.y),
  );
  assert.ok(fronts(split).at(-1).y < m.height / 2);
  assert.equal(fronts(full).length, 6);
  assert.equal(fronts(full)[0].y, 155);
  assert.ok(fronts(full).at(-1).y > m.height * 0.75);
  assert.ok(full.panels.find((p) => p.key === 'db0-5'));
  assert.equal(full.panels.find((p) => p.key === 'df0-0').pantryStorage.settingsKey, 'full-df0-0');
  assert.equal(fronts(split)[0].y, 145);
  assert.equal(buildModule(item('trayPantry')).m.pantryLayout, 'drawers');
});

test('knobs, cup pulls and edge pulls put the right marks on the selected front', () => {
  const cabinet = item('base', { handle: 'knob', pullHeight: 50, pullInset: 44 });
  const knob = buildModule(cabinet).panels.find((p) => p.key === 'door0');
  const marks = knob.holes.filter((h) => h.kind === 'Handle fixing');
  assert.equal(marks.length, 1);
  assert.equal(marks[0].x, knob.width - 44);
  assert.equal(marks[0].y, knob.height / 2);
  const cup = buildModule({ ...cabinet, handle: 'cup', pullInset: 100 });
  const cupMarks = cup.panels.find((p) => p.key === 'door0').holes.filter((h) => h.kind === 'Handle fixing');
  assert.equal(cupMarks.length, 2);
  assert.equal(cupMarks[0].y, cupMarks[1].y);
  const edge = buildModule({ ...cabinet, handle: 'edgePull', edgePullPosition: 'bottom' });
  assert.ok(edge.hardware.some((h) => h.sku === 'EDGE-PULL'));
  assert.ok(edge.panels.find((p) => p.key === 'door0').ops.some((o) => o.note.includes('bottom edge')));
  assert.ok(!edge.panels.find((p) => p.key === 'door0').holes.some((h) => h.kind === 'Handle fixing'));
});

test('room openings check the doorway, inward swing, and window sill', () => {
  const cabinet = item('base', { x: 400 });
  const door = { kind: 'Door', wall: 'back', at: 400, sill: 0, width: 800, height: 2100 };
  const warnings = (position, feature = door) =>
    buildProject({ modules: [{ ...cabinet, ...position }], room: { features: [feature] } }).warnings;
  assert.match(warnings({})[0]?.text ?? '', /blocks room door/i);
  assert.match(warnings({ z: 300 })[0]?.text ?? '', /door swing/i);
  assert.deepEqual(warnings({ z: 801 }), []);
  assert.deepEqual(warnings({ x: 1200 }), []);
  const window = { ...door, kind: 'Window', sill: 1000, height: 900 };
  assert.deepEqual(warnings({}, window), []);
  assert.match(warnings({ y: 800 }, window)[0]?.text ?? '', /blocks room window/i);
  assert.ok(warnings({ x: 100, z: 600, angle: 90 }, { ...door, wall: 'left' })
    .some((warning) => /door swing/i.test(warning.text)));
  assert.ok(warnings({ x: 400, z: 2640 }, { ...door, wall: 'front' })
    .some((warning) => /blocks room door/i.test(warning.text)));
});

test('pantry mounting plies reach the underside of standard and thicker fixed shelves', () => {
  for (const type of ['splitPantry', 'larderStorage']) {
    for (const pantryStorage of [{}, { 'pantry-divider-0': { thickness: 25 } }]) {
      const { panels, solids } = buildModule(item(type, { pantryStorage }));
      const shelf = solids.find((solid) => solid.name === 'Shelf above drawers');
      if (Object.keys(pantryStorage).length) assert.equal(shelf.h, 25);
      const supports = solids.filter((solid) => solid.name === 'Drawer mounting panel ply');
      assert.equal(supports.length, 4);
      for (const support of supports) {
        assert.ok(Math.abs(support.y + support.h - shelf.y) < 1e-8);
        const part = panels.find((panel) => panel.id === support.panelId);
        assert.ok(Math.abs(part.height - support.h) < 1e-8);
      }
    }
  }
});

test('automatic and explicit runners use the same travel in the drawing and clearance warnings', () => {
  for (const runner of ['Side mount', 'Blum MERIVOBOX K']) {
    const cabinet = item('drawers', { runner, depth: 550 });
    const plan = (depth, pantryStorage) =>
      buildProject({ modules: [{ ...cabinet, pantryStorage }], room: { depth } });
    const travel = (design) =>
      design.modules[0].solids.find((solid) => solid.panelId === cabinet.id + ':df0-0').motion.travel;
    const automatic = plan(900);
    const explicit = plan(900, { 'df0-0': { runnerLength: 500 } });
    assert.equal(travel(automatic), 500);
    assert.equal(travel(explicit), 500);
    assert.match(automatic.warnings[0].text, /strike a room wall/);
    assert.deepEqual(automatic.warnings, explicit.warnings);
    assert.deepEqual(plan(1100).warnings, []);
  }
});

test('drawer fronts retain derived fractional heights in the drawing and cutting list', () => {
  const cabinet = item('drawers');
  const design = buildProject({ modules: [cabinet] });
  const cuts = toCutParts(design);
  const fronts = design.parts.filter((panel) => panel.key.startsWith('df'));
  assert.equal(fronts.length, 3);
  for (const panel of fronts) {
    const solid = design.modules[0].solids.find((solid) => solid.panelId === panel.id);
    const cut = cuts.find((cut) => cut.id === panel.id);
    assert.ok(Math.abs(cut.height - 242.66666666666667) < 1e-8);
    assert.equal(cut.height, solid.h);
  }
});
