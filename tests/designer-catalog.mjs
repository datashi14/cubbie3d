import test from 'node:test';
import { alignmentChanges } from '../public/designer/arrange.js';
import assert from 'node:assert/strict';
import {
  assemblyTypes,
  roomTemplates,
  createRoomLayout,
  catalogGroups,
  catalogName,
  instantiateAssembly,
  modulesForItem,
  placeInRoom,
  studioModule,
} from '../public/designer/catalog.js';
import {
  buildModule,
  buildProject,
  defaultRoom,
  footprint,
  makeModule,
  presets,
  toCutParts,
} from '../public/designer/model.js';
import { furnitureTypes } from '../public/designer/furniture.js';

test('catalog covers the model registry and all built-in assemblies', () => {
  const keys = Object.values(catalogGroups).flat();
  for (const key of Object.keys(presets)) assert.ok(keys.includes(key), key);
  for (const key of Object.keys(assemblyTypes)) {
    assert.ok(keys.includes('assembly:' + key));
    const members = instantiateAssembly(key);
    assert.equal(new Set(members.map((m) => m.id)).size, members.length);
    const d = buildProject({ modules: members });
    assert.deepEqual(d.warnings, [], key);
    assert.equal(toCutParts(d).length, d.parts.length);
    for (const m of d.modules) assert.ok(m.panels.length);
  }
});

test('blind corner has a fixed rectangular blank and a separate door on its outer hinge post', () => {
  for (const hand of ['left', 'right']) {
    const d = buildModule(makeModule('blindBase', { hand }));
    const blank = d.solids.find((s) => s.name === 'Fixed blind corner front');
    const door = d.solids.find((s) => s.name === 'Door 1');
    assert.ok(blank && door?.motion);
    assert.equal(blank.motion, undefined);
    const side = d.panels.find((s) => s.key === (hand === 'left' ? 'l' : 'r'));
    assert.ok(side.holes.some((h) => h.kind === 'Hinge plate'));
    if (hand === 'right') assert.ok(door.x >= blank.x + blank.w);
    else assert.ok(blank.x >= door.x + door.w);
  }
  const [back, ret] = instantiateAssembly('cornerBase');
  assert.equal(ret.angle, 270);
  assert.equal(ret.z, back.depth + back.overhang);
  assert.ok(footprint(ret).width + ret.overhang < back.blindWidth);
});

test('walk-in towers face into the aisle and upper modules use the room levels', () => {
  const u = instantiateAssembly('walkInU');
  assert.deepEqual([...new Set(u.map((m) => m.angle))], [0, 270, 90]);
  assert.ok(
    u
      .filter((m) => m.type === 'closetTower')
      .every((m) => buildModule(m).hardware.some((h) => h.sku === 'RAIL')),
  );
  const room = { wallHeight: 1520, upperHeight: 2280, workHeight: 920 };
  const l = instantiateAssembly('lKitchen', { room });
  assert.ok(l.filter((m) => m.y > 0).every((m) => m.y === 1520 && m.height === 760));
  assert.ok(l.filter((m) => m.worktop !== 'none').every((m) => m.height + m.topThickness === 920));
});

test('table and seat frames have separate cuttable post plies, aprons and surfaces', () => {
  for (const type of furnitureTypes) {
    const d = buildModule(makeModule(type));
    const keys = d.panels.map((p) => p.key);
    assert.equal(keys.filter((k) => k.startsWith('leg-')).length, 8);
    assert.equal(keys.filter((k) => k.startsWith('apron-')).length, 4);
    assert.ok(keys.includes('surface'));
    assert.ok(!keys.includes('back') && !keys.includes('floor'));
    for (const p of d.panels) {
      const s = d.solids.find((s) => s.panelId === p.id);
      const [width, height, thickness] =
        p.axis === 'xy' ? [s.w, s.h, s.d] : p.axis === 'zy' ? [s.d, s.h, s.w] : [s.w, s.d, s.h];
      assert.deepEqual([p.width, p.height, p.thickness], [width, height, thickness]);
    }
  }
  const d = buildModule(
    makeModule('diningChair', { height: 920, seatHeight: 460, legInset: 12, thickness: 20 }),
  );
  const solid = (k) => d.solids.find((s) => s.panelId?.endsWith(':' + k));
  const seat = solid('surface'),
    back = solid('leg-Rear-left-1'),
    front = solid('leg-Front-left-1');
  assert.equal(back.h, 920);
  assert.equal(seat.z, back.z + back.d);
  assert.equal(front.h, seat.y);
  assert.equal(seat.y + seat.h, 460);
  assert.ok(solid('backrest') && solid('seat-ledge'));
  assert.ok(buildModule(makeModule('bench', { legInset: 300 })).warnings.length);
});

test('saved assemblies and modules are independent copies with preserved levels, orientations and component settings', () => {
  const project = [
    makeModule('diningTable', { x: 100, z: 25 }),
    makeModule('wall', { x: 580, z: 300, angle: 90, partSettings: { l: { band: 'My oak' } } }),
  ];
  const saved = [{ id: 'my-layout', name: 'Desk corner', modules: project }];
  const key = 'assembly:custom:my-layout';
  assert.equal(catalogName(key, [], saved), 'Desk corner');
  const copy = modulesForItem(key, { savedAssemblies: saved });
  assert.equal(copy[0].x, 0);
  assert.equal(copy[1].x, 480);
  assert.equal(copy[1].z, 275);
  assert.equal(copy[1].y, 1450);
  assert.equal(copy[1].angle, 90);
  assert.notEqual(copy[1].id, project[1].id);
  copy[1].partSettings.l.band = 'Changed';
  assert.equal(project[1].partSettings.l.band, 'My oak');
  const again = instantiateAssembly('custom:my-layout', { templates: saved, x: 300, z: 450 });
  assert.equal(again[0].x, 300);
  assert.equal(again[1].z, 725);
  assert.notEqual(again[0].id, copy[0].id);
  assert.throws(() => instantiateAssembly('custom:missing', { templates: saved }));
});

test('room placement stacks uppers and wraps a floor cabinet onto an available row', () => {
  const room = { ...defaultRoom(), width: 1000 };
  const existing = [studioModule('base', room)];
  const upper = placeInRoom([studioModule('wall', room)], existing, room);
  assert.equal(upper[0].x, 0);
  assert.equal(upper[0].z, 0);
  assert.ok(upper[0].y > existing[0].height);
  const floor = placeInRoom([studioModule('base', room)], existing, room);
  assert.equal(floor[0].x, 0);
  assert.equal(floor[0].z, existing[0].depth);
  assert.equal(upper[0].type, 'wall');
});

test('aligning rotated footprints holds the reference, elevations and unselected pieces in place', () => {
  const modules = [
    makeModule('base', { id: 'anchor', x: 500, z: 230, width: 600, depth: 350, angle: 270 }),
    makeModule('wall', { id: 'upper', x: 220, z: 100, y: 1460, width: 800, depth: 340 }),
    makeModule('bench', { id: 'bench', x: 950, z: 25, width: 1000, depth: 420, angle: 90 }),
    makeModule('diningChair', { id: 'alone', x: 2900, z: 500 }),
  ];
  const initial = structuredClone(modules);
  for (const [mode, axis, size, fraction] of [
    ['left', 'x', 'width', 0],
    ['right', 'x', 'width', 1],
    ['centerX', 'x', 'width', 0.5],
    ['back', 'z', 'depth', 0],
    ['front', 'z', 'depth', 1],
    ['centerZ', 'z', 'depth', 0.5],
  ]) {
    const changes = alignmentChanges(modules, 'anchor', ['anchor', 'upper', 'bench', 'bench'], mode);
    assert.deepEqual(
      changes.map((x) => x.id),
      ['upper', 'bench'],
    );
    const ref = footprint(modules[0]);
    const landmark = ref[axis] + fraction * ref[size];
    for (const change of changes) {
      const original = modules.find((m) => m.id === change.id);
      const adjusted = footprint({ ...original, ...change });
      assert.equal(adjusted[axis] + fraction * adjusted[size], landmark);
      const other = axis === 'x' ? 'z' : 'x';
      assert.equal(adjusted[other], original[other]);
      assert.equal(change.y, undefined);
    }
  }
  assert.deepEqual(modules, initial);
  assert.throws(() => alignmentChanges(modules, 'anchor', ['anchor'], 'back'));
  assert.throws(() => alignmentChanges(modules, 'anchor', ['missing'], 'front'));
});

test('whole room templates fit their example envelope and separate reference furniture from shop parts', () => {
  for (const key of Object.keys(roomTemplates)) {
    const { room, modules } = createRoomLayout(key);
    assert.ok(room.showEnvelope && room.features.some((f) => f.kind === 'Door'));
    const design = buildProject({ room, modules });
    assert.deepEqual(design.warnings, [], key);
    assert.ok(design.parts.length);
    const references = design.modules.filter(({ m }) => m.type.endsWith('Reference'));
    for (const reference of references) {
      assert.ok(reference.solids.length > 1);
      assert.equal(reference.panels.length, 0);
      assert.equal(reference.hardware.length, 0);
    }
  }
  const { room, modules } = createRoomLayout('bedroom', { width: 4500, depth: 4000, height: 2350 });
  assert.deepEqual([room.width, room.depth, room.height], [4500, 4000, 2350]);
  assert.equal(modules.find((m) => m.type === 'bedReference').x, 1450);
});
