import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applyCommands, commands, projectContext } from '../public/commands.js';
const p = {
  id: 'p',
  name: 'Studio',
  modules: [],
  parts: [{ id: 'manual', name: 'Extra', width: 300, height: 75, qty: 1, edges: [] }],
  settings: {},
};
test('tool schemas on the server match the browser and CLI', async () =>
  assert.deepEqual(
    JSON.parse(await readFile(new URL('../server/tool-schema.json', import.meta.url), 'utf8')),
    commands,
  ));
test('model tools build the same design and cutting plan and preserve manually added parts', () => {
  const actions = [
    { tool: 'add_cabinet', args: { type: 'bookcase', width: 800, height: 1800, depth: 360, shelves: 4 } },
    { tool: 'set_sheet', args: { kerf: 2.5 } },
    { tool: 'generate_cut_list', args: {} },
  ];
  const q = applyCommands(p, actions);
  assert.equal(q.modules.length, 1);
  assert.equal(p.modules.length, 0);
  assert.equal(q.parts[0].id, 'manual');
  assert.ok(q.parts.length >= 8);
  const ctx = projectContext(q);
  assert.ok(ctx.plan.sheets >= 2);
  assert.equal(ctx.plan.unplaced, 0);
  const r = applyCommands(q, [{ tool: 'generate_cut_list', args: {} }]);
  assert.equal(q.parts.length, r.parts.length);
});
test('invalid tools, bad args and stale references fail atomically', () => {
  for (const action of [
    { tool: 'publish', args: {} },
    { tool: 'add_cabinet', args: { type: 'bookcase', width: -5 } },
    { tool: 'edit_part', args: { id: 'absent' } },
    { tool: 'set_sheet', args: { margin: 1000, width: 100 } },
    { tool: 'rename_project', args: { name: 'x', script: 'x' } },
    { tool: 'remove_part', args: JSON.parse('{"__proto__":{},"id":"manual"}') },
  ])
    assert.throws(() =>
      applyCommands(p, [{ tool: 'rename_project', args: { name: 'Replacement' } }, action]),
    );
  assert.equal(p.name, 'Studio');
  assert.equal(p.parts.length, 1);
});
