import test from 'node:test';
import assert from 'node:assert/strict';
import { optimize } from '../public/optimizer.js';
const panel = (id, width, height, extra = {}) => ({
  id,
  name: id,
  width,
  height,
  qty: 1,
  rotate: true,
  material: 'Birch',
  edges: [false, false, false, false],
  ...extra,
});
const settings = { width: 100, height: 100, kerf: 0, margin: 0 };
test('one full-width crosscut finishes two halves, preserving banded metres', () => {
  const p = optimize([panel('side', 100, 50, { qty: 2, edges: [true, false, false, false] })], settings);
  assert.equal(p.sheets.length, 1);
  assert.equal(p.cutLength, 100);
  assert.equal(p.edgeLength, 200);
  assert.equal(p.waste, 0);
});
test('trim, kerf and fixed grain affect the sheet count', () => {
  const rows = [panel('a', 100, 50, { qty: 2, rotate: false })];
  assert.equal(optimize(rows, { ...settings, kerf: 3 }).sheets.length, 2);
  assert.equal(optimize(rows, { ...settings, margin: 2 }).unplaced.length, 2);
  const p = panel('rotated', 80, 60, { edges: [true, false, false, false] });
  const a = optimize([p], { ...settings, width: 60, height: 80 });
  assert.equal(a.sheets[0].placements[0].rotated, true);
  assert.deepEqual(a.sheets[0].placements[0].edges, [false, true, false, false]);
  assert.equal(a.edgeLength, 80);
  assert.equal(
    optimize([{ ...p, rotate: false }], { ...settings, width: 60, height: 80 }).unplaced.length,
    1,
  );
});
test('available boards and recoverable offcuts respect material, thickness and quantities', () => {
  const stock = [
    { id: 'thick', kind: 'sheet', material: 'Birch', qty: 4, width: 100, height: 100, thickness: 24 },
    { id: 'scrap', kind: 'offcut', material: 'Birch', qty: 1, width: 55, height: 100, thickness: 18 },
  ];
  const p = optimize(
    [panel('a', 55, 100, { qty: 2, thickness: 18 }), panel('b', 80, 90, { thickness: 24 })],
    { ...settings, useStock: true },
    stock,
  );
  assert.equal(p.placed, 2);
  assert.equal(p.unplaced.length, 1);
  assert.equal(p.sheets[0].stockId, 'thick');
  assert.equal(p.sheets[1].stockId, 'scrap');
  const q = optimize(
    [
      panel('a', 10, 10, { thickness: 6 }),
      panel('b', 10, 10, { thickness: 18 }),
      panel('c', 10, 10, { material: 'Oak' }),
    ],
    settings,
  );
  assert.equal(q.sheets.length, 3);
});
test('invalid sizes and counts are reported', () => {
  const p = optimize(
    [panel('x', 0, 200), panel('a', 30, 40, { qty: 10000000 }), panel('b', 30, 40, { qty: -2 })],
    settings,
  );
  assert.equal(p.sheets.length, 0);
  assert.equal(p.invalid.length, 3);
  assert.equal(p.waste, 0);
});
test('all strategies keep parts and offcuts non-overlapping and within the usable rectangle', () => {
  let seed = 1081;
  const random = () => (seed = (48271 * seed) % 2147483647) / 2147483647;
  for (const strategy of ['optimal', 'square', 'long'])
    for (let n = 0; n < 14; n++) {
      const parts = Array.from({ length: 18 }, (_, i) =>
        panel('r' + i, Math.floor(random() * 400 + 20), Math.floor(random() * 500 + 20), { qty: 2 }),
      );
      const plan = optimize(parts, { width: 1000, height: 750, kerf: 3.2, margin: 7, strategy });
      assert.equal(plan.placed, 36);
      for (const sh of plan.sheets) {
        const boxes = [...sh.placements, ...sh.offcuts];
        boxes.forEach((p, i) => {
          assert.ok(p.x >= 7 && p.y >= 7 && p.x + p.width <= 993.00001 && p.y + p.height <= 743.00001);
          for (const q of boxes.slice(i + 1))
            assert.ok(
              p.x + p.width <= q.x + 0.000001 ||
                q.x + q.width <= p.x + 0.000001 ||
                p.y + p.height <= q.y + 0.000001 ||
                q.y + q.height <= p.y + 0.000001,
            );
        });
      }
    }
});
