import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProject, makeModule, toCutParts } from '../public/designer/model.js';
import { estimateCost, estimateInputs } from '../public/ops-estimate.js';
import { defaultSettings, optimize } from '../public/optimizer.js';

test('whole-sheet quotes use the same grain orientation and sheet quantities as the cut planner', () => {
  const project = {
    id: 'pantry',
    modules: [makeModule('splitPantry', { id: 'testpantry' })],
    settings: defaultSettings,
  };
  project.parts = toCutParts(buildProject(project));
  const stock = [
    { name: 'Paint-grade MDF', thickness: 19.05 },
    { name: 'Hardboard', thickness: 6.35 },
  ].map(({ name, thickness }, index) => ({
    id: 'sheet-' + index,
    kind: 'sheet',
    material: name,
    width: 2440,
    height: 1220,
    thickness,
    price: 100,
    qty: 0,
  }));
  const plan = optimize(project.parts, project.settings, stock);
  const cost = estimateCost(project, estimateInputs(project), { stock, terms: { currency: 'USD' } }, 'stock');
  const boards = cost.rows.filter((row) => row.category === 'Board');
  assert.equal(plan.placed, 32);
  assert.equal(plan.fullSheets, 6);
  assert.deepEqual(plan.unplaced, []);
  assert.deepEqual(boards.map(({ name, quantity, total }) => [name, quantity, total]), [
    ['Hardboard · 2440 × 1220 mm', 1, 100],
    ['Paint-grade MDF · 2440 × 1220 mm', 5, 500],
  ]);
});
