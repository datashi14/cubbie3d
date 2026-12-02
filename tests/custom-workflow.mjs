import test from 'node:test';
import assert from 'node:assert/strict';
import { makeModule, buildModule, buildProject, toCutParts } from '../public/designer/model.js';
import { applyCommands, projectContext } from '../public/commands.js';
import { backupWorkspace, decodeWorkspace } from '../public/ops-backup.js';
import { reviewProject } from '../public/review.js';

const project = () => ({ id: 'work', name: 'Custom tool shelf', parts: [], modules: [] });
const action = (tool, args) => ({ tool, args });
const reviewPlan = { invalid: [], unplaced: [] };
test('three panel planes produce matching solids and cuts with exact stock thickness', () => {
  const m = makeModule('custom', { id: 'piece', thickness: 19.05 });
  m.components = ['xy', 'zy', 'xz'].map((plane) => ({
    id: plane,
    name: plane,
    plane,
    length: 304.8,
    breadth: 152.4,
    x: 5,
    y: 6,
    z: 7,
  }));
  const built = buildModule(m);
  assert.equal(built.warnings.length, 0);
  assert.deepEqual(
    built.solids.map((s) => [s.w, s.h, s.d]),
    [
      [304.8, 152.4, 19.05],
      [19.05, 152.4, 304.8],
      [304.8, 19.05, 152.4],
    ],
  );
  for (const part of built.panels)
    assert.deepEqual([part.width, part.height, part.thickness], [304.8, 152.4, 19.05]);
  assert.equal(built.hardware.length, 0);
  const rows = toCutParts(buildProject({ modules: [m] }));
  assert.equal(rows.length, 3);
  assert.equal(new Set(rows.map((v) => v.id)).size, 3);
  m.components[2].x = m.width;
  assert.match(buildModule(m).warnings[0].text, /extends beyond/);
});
test('AI tools insert an editable assembly, assign actual stock and edit a user-defined panel', () => {
  const p = applyCommands(project(), [
    action('add_assembly', { layout: 'walkInL' }),
    action('add_cabinet', { type: 'custom' }),
    action('add_component', { id: '$last', name: 'Divider', plane: 'zy', length: 190.5, breadth: 304.8 }),
    action('apply_material', { id: '$last', recipe: 'mdf-3-4', target: 'case' }),
    action('generate_cut_list', {}),
  ]);
  const m = p.modules.at(-1),
    component = m.components.at(-1);
  assert.ok(p.modules.some((v) => v.angle === 270));
  assert.equal(m.thickness, 19.05);
  assert.equal(p.parts.find((v) => v.id.endsWith(component.id)).thickness, 19.05);
  assert.equal(projectContext(p).modules.at(-1).components[1].id, component.id);
  const before = structuredClone(p);
  const changed = applyCommands(p, [
    action('edit_component', { id: m.id, component: component.id, length: 457.2 }),
  ]);
  assert.equal(changed.modules.at(-1).components.at(-1).length, 457.2);
  const removed = applyCommands(changed, [action('remove_component', { id: m.id, component: component.id })]);
  assert.equal(removed.modules.at(-1).components.length, 1);
  assert.deepEqual(p, before);
  assert.throws(() => applyCommands(p, [action('remove_component', { id: m.id, component: 'unknown' })]));
  const state = {
    projects: [p],
    activeId: p.id,
    assemblyPresets: [{ id: 'saved', name: 'Closet', modules: p.modules }],
  };
  assert.deepEqual(
    decodeWorkspace(JSON.stringify(backupWorkspace(state))).assemblyPresets[0].modules,
    p.modules,
  );
  m.components[1].id = m.components[0].id;
  assert.throws(() => backupWorkspace(state), /unique ID/);
});
test('before cutting finds new, changed and obsolete rows separately, tolerating reordering and manual edits', () => {
  let p = project();
  p = applyCommands(p, [
    action('add_cabinet', { type: 'custom' }),
    action('add_part', { name: 'Loose spacer', width: 35, height: 70 }),
    action('generate_cut_list', {}),
  ]);
  assert.equal(reviewProject(p, reviewPlan).changed, 0);
  const v = p.modules[0];
  v.components[0].length -= 7.9375;
  v.components.push({ ...v.components[0], id: 'new', name: 'Cleat' });
  p.parts.push({ ...p.parts.at(-1), id: 'old', name: 'Removed' });
  p.parts.reverse();
  const report = reviewProject(p, {
    invalid: [{ name: 'Bad part', reason: 'Dimensions' }],
    unplaced: [
      { id: 'x', name: 'Long shelf' },
      { id: 'x', name: 'Long shelf' },
    ],
  });
  assert.deepEqual([report.missing, report.changed, report.removed], [1, 1, 1]);
  assert.deepEqual(report.unplaced, [{ name: 'Long shelf', qty: 2 }]);
  assert.equal(report.invalid.length, 1);
});
test('fractional case stock keeps exact generated face dimensions', () => {
  const data = buildModule(makeModule('bookcase', { width: 628.65, thickness: 19.05 }));
  assert.equal(data.panels.find((p) => p.key === 'floor').width, 590.55);
});
test('AI can align pieces to a rotated reference without moving the reference or the other coordinate', () => {
  const p = project();
  p.modules = [
    makeModule('base', { id: 'anchor', angle: 90, x: 50 }),
    makeModule('base', { id: 'target', x: 750, z: 300 }),
  ];
  const aligned = applyCommands(p, [
    action('align_items', { reference: 'anchor', items: ['target'], mode: 'right' }),
  ]);
  assert.equal(aligned.modules[1].x, 10);
  assert.equal(aligned.modules[1].z, 300);
  assert.deepEqual(aligned.modules[0], p.modules[0]);
  assert.throws(() =>
    applyCommands(p, [action('align_items', { reference: 'anchor', items: [], mode: 'right' })]),
  );
});
