import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyCommands, executeCommands, projectContext, commands } from '../public/commands.js';
import { makeModule, buildProject } from '../public/designer/model.js';
const desk = () => ({
  name: 'Office',
  id: 'w',
  parts: [
    {
      id: 'manual',
      name: 'Desk',
      material: 'Birch plywood',
      width: 100,
      height: 300,
      qty: 1,
      edges: [true, false, false, false],
    },
  ],
  modules: [makeModule('base', { id: 'a', name: 'Base' })],
});
const cmd = (tool, args = {}) => ({ tool, args });

test('registries used by browser, model server and file tools agree', () => {
  assert.deepEqual(
    JSON.parse(readFileSync(new URL('../server/tool-schema.json', import.meta.url))),
    commands,
  );
});
test('configure interior, modify a real panel, preserve independent rows through transfer', () => {
  const p = desk(),
    design = applyCommands(p, [
      cmd('edit_cabinet', { id: 'a', sections: 2, runner: 'Undermount', sheen: 'Satin' }),
      cmd('edit_column', { id: 'a', column: 2, shelves: 0, drawers: 2 }),
      cmd('edit_panel', {
        id: 'a',
        panel: 'l',
        widthOffset: 6,
        band: 'Black',
        grain: 'height',
        edges: [true, false, true, false],
        paintRAL: '9005',
        sheen: 'Matt',
      }),
      cmd('generate_cut_list'),
    ]);
  assert.equal(design.modules[0].cells[1].drawers, 2);
  assert.deepEqual(design.parts[0], p.parts[0]);
  const panel = buildProject(design).parts.find((r) => r.key === 'l');
  assert.equal(panel.band, 'Black');
  assert.equal(panel.paint.ral, '9005');
  assert.ok(projectContext(design).panelIndex[0].panels.some((i) => i.key === 'l'));
  assert.deepEqual(p.modules[0].sections, 1);
});
test('copy, move, saved project presets, material replacement and common heights', () => {
  const result = applyCommands(desk(), [
    cmd('save_cabinet_preset', { id: 'a', name: 'Fixture' }),
    cmd('add_from_preset', { preset: 'Fixture', name: 'Counter' }),
    cmd('copy_cabinet', { id: '$last', name: 'Return', angle: 90 }),
    cmd('move_cabinet', { id: '$last', x: 800, z: 600 }),
    cmd('replace_material', { from: 'Birch plywood', to: 'Walnut ply' }),
    cmd('set_room', { continuousRuns: true, worktopBlank: 2000, workHeight: 935, alignCabinets: true }),
  ]);
  assert.equal(result.modules.length, 3);
  assert.equal(new Set(result.modules.map((m) => m.id)).size, 3);
  assert.equal(result.modules[0].height, 905);
  assert.equal(result.modules[2].z, 600);
  assert.equal(result.parts[0].material, 'Walnut ply');
  assert.equal(result.room.worktopBlank, 2000);
  assert.equal(result.cabinetPresets[0].module.material, 'Birch plywood');
});
test('read-only reports use the current draft and browser stock records', () => {
  const p = desk();
  p.costSource = 'plan';
  const r = executeCommands(
    p,
    [
      cmd('generate_report', { kind: 'estimate' }),
      cmd('generate_report', { kind: 'elevation' }),
      cmd('generate_report', { kind: 'drilling_cards' }),
    ],
    {
      terms: { currency: 'USD' },
      stock: [{ kind: 'sheet', name: 'Birch plywood', width: 1000, height: 1000, price: 100 }],
    },
  );
  assert.equal(r.changed, false);
  assert.deepEqual(r.project, p);
  assert.equal(r.reports.length, 3);
  assert.equal(JSON.parse(r.reports[0].content).subtotal, 3);
  assert.equal(JSON.parse(r.reports[0].content).currency, 'USD');
  assert.throws(
    () => executeCommands(p, [cmd('generate_report', { kind: 'estimate' })], { stock: [{ price: 100 }] }),
    /convert/i,
  );
  assert.match(r.reports[1].content, /<svg/);
  assert.match(r.reports[2].content, /<!doctype html>/);
  const mixed = executeCommands(p, [
    cmd('rename_project', { name: '<script>client</script>' }),
    cmd('generate_report', { kind: 'drilling_cards' }),
  ]);
  assert.equal(mixed.changed, true);
  assert.ok(!mixed.reports[0].content.includes('<script>'));
});

test('assistant cut-plan export waits for updated design dimensions and keeps reviewed grain locks', () => {
  const project = applyCommands(desk(), [cmd('generate_cut_list')]);
  const action = cmd('generate_report', { kind: 'cut_plan' });
  assert.ok(JSON.parse(executeCommands(project, [action]).reports[0].content).placed > 1);
  const edited = applyCommands(project, [cmd('edit_cabinet', { id: 'a', width: 750 })]);
  assert.throws(() => executeCommands(edited, [action]), /Cut list is out of date/);
  const back = edited.parts.find((part) => part.id === 'a:back');
  const refreshed = executeCommands(edited, [
    cmd('edit_part', { id: back.id, rotate: false }),
    cmd('generate_cut_list'),
    action,
  ]);
  const placements = JSON.parse(refreshed.reports[0].content).sheets.flatMap((s) => s.placements);
  assert.equal(placements.find((part) => part.id === back.id).rotate, false);
});

test('a mixed-job estimate includes manual parts, panels, hardware and purchased items once', () => {
  const p = desk();
  p.modules[0].appliance = 'Sink';
  p.parts[0].material = 'Manual board';
  p.parts[0].band = 'Manual edging';
  const generated = applyCommands(p, [cmd('generate_cut_list')]);
  const workspace = {
    terms: { currency: 'USD' },
    stock: [{ kind: 'sheet', name: 'Manual board', width: 1000, height: 1000, price: 100 }],
  };
  const estimate = (project, id) => JSON.parse(
    executeCommands(project, [cmd('generate_report', { kind: 'estimate', ...(id ? { id } : {}) })], workspace)
      .reports[0].content,
  );
  const mixed = estimate(generated);
  assert.equal(mixed.rows.find((row) => row.name === 'Manual board').total, 3);
  assert.equal(mixed.rows.find((row) => row.name === 'Manual edging').quantity, 0.1);
  const cabinet = estimate(generated, 'a');
  assert.deepEqual(mixed.rows.filter((row) => !row.name.startsWith('Manual ')), cabinet.rows);
  assert.equal(mixed.rows.find((row) => row.name === 'Carcass screw').quantity, 8);
  assert.equal(mixed.rows.find((row) => row.name === 'Sink').quantity, 1);
  assert.ok(mixed.missing.some((row) => row.name === 'Sink'));
});
test('validate generated geometry and reject unsupported fields in whole atomic edit batches', () => {
  const p = desk();
  for (const action of [
    cmd('edit_panel', { id: 'a', panel: 'constructor', material: 'Oak' }),
    cmd('edit_panel', { id: 'a', panel: 'l', widthOffset: -10000 }),
    cmd('edit_column', { id: 'a', column: 4, shelves: 1 }),
    cmd('edit_cabinet', { id: 'a', color: 'url(https://invalid.example/)' }),
    cmd('set_worktop_cutout', { id: 'a', x: 0, z: 0, width: 300, depth: 300 }),
    cmd('set_proposal', { option: 4, markup: 10 }),
    cmd('edit_cabinet', { id: 'a', nested: { foo: 'bar' } }),
  ])
    assert.throws(() => applyCommands(p, [cmd('rename_project', { name: 'New' }), action]));
  assert.equal(p.name, 'Office');
});
test('cutout and niche report follow actual geometry and proposal variants are distinct', () => {
  const p = desk();
  p.modules[0] = makeModule('sink', { id: 'a', width: 880 });
  const run = applyCommands(p, [
    cmd('fit_niche', { id: 'a', wf: 900, wc: 920, hl: 870, hr: 865, scribe: 10 }),
    cmd('set_worktop_cutout', { id: 'a', x: 150, z: 50, width: 400, depth: 300 }),
    cmd('set_proposal', { client: 'Sample', name: 'Standard' }),
    cmd('set_proposal', { option: 2, name: 'Installed', discountType: 'fixed', discount: 140 }),
  ]);
  assert.equal(run.modules[0].width, 920);
  assert.equal(run.modules[0].fillRight, 30);
  assert.equal(run.modules[0].cutout.width, 400);
  assert.equal(run.offer.options[1].discount, 140);
  assert.equal(run.offer.currency, 'USD');
});

test('AI pricing edits preserve the units of existing fixed amounts', () => {
  const project = desk();
  project.offer = { options: [{ name: 'Original', extras: [{ name: 'Fitting', amount: 150 }] }] };
  const edit = [cmd('set_proposal', { discountType: 'fixed', discount: 10 })];
  assert.throws(() => applyCommands(project, edit), /convert/i);
  assert.throws(() => applyCommands(project, edit, { terms: { currency: 'EUR' } }), /convert/i);
  assert.equal(project.offer.options[0].extras[0].amount, 150);
  const updated = applyCommands(project, edit, { terms: { currency: 'USD' } });
  assert.equal(updated.offer.currency, 'USD');
  assert.equal(updated.offer.options[0].discount, 10);
});
