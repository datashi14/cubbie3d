import test from 'node:test';
import assert from 'node:assert/strict';
import { makeModule } from '../public/designer/model.js';
import { prepareShopPacket, shopPacketHtml } from '../public/shop-packet.js';
import { drillingHtml, workshopCards } from '../public/designer/documents.js';
import { drawSheet } from '../public/planner.js';
import { partCode } from '../public/ui.js';
import { shelfDeflection } from '../public/designer/sag.js';
import { optimize } from '../public/optimizer.js';

test('ordered saw passes cover the modeled kerf edge of each guillotine split', () => {
  const panel = { id: 'a', width: 60, height: 40, qty: 1 };
  const plan = optimize([panel], { width: 100, height: 100, margin: 0, kerf: 3 });
  assert.equal(plan.sheets[0].passes.length, 2);
  assert.deepEqual(new Set(plan.sheets[0].passes.map((v) => v.axis)), new Set(['X', 'Y']));
  assert.equal(
    plan.sheets[0].passes.reduce((n, v) => n + v.to - v.from, 0),
    plan.cutLength,
  );
  assert.ok(plan.sheets[0].passes.every((v) => v.partId === 'a' && v.copy === 0));
  for (const pass of plan.sheets[0].passes) assert.equal(pass.at, pass.axis === 'X' ? 60 : 40);
});

test('shop packet shares cut and drill IDs, shows clean shop datums, and identifies drawer glue contacts', () => {
  const project = {
    id: 'pantry',
    name: 'Pantry <shop>',
    settings: {},
    parts: [
      { id: 'manual', name: 'Jig blank', width: 65, height: 30, qty: 1 },
      { id: 'old', moduleId: 'pantry', name: 'Removed plank', width: 200, height: 100 },
    ],
    modules: [makeModule('splitPantry', { id: 'pantry', x: 150 })],
  };
  const packet = prepareShopPacket(project);
  assert.equal(project.parts.length, 2);
  const html = shopPacketHtml(project, packet, drawSheet);
  const bottom = packet.design.parts.find((p) => p.key === 'db0-0');
  const bottomCode = partCode(packet.rows, bottom.id);
  assert.equal(bottom.glueRegions.length, 4);
  assert.ok(bottom.glueRegions.every((g) => g.width > 0 && g.height > 0 && g.x + g.width <= bottom.width));
  assert.ok(html.includes('<h3>' + bottomCode + ' · Drawer bottom</h3>'));
  assert.ok(html.includes('">' + bottomCode + '</text>'));
  assert.match(html, /Drawer wall|Glue or laminate/);
  assert.match(html, /Runner pilot/);
  assert.match(html, /Label|Parts to cut|Dry-fit and assemble/);
  assert.match(html, /Jig blank/);
  assert.doesNotMatch(html, /Removed plank|Pantry <shop>/);

  const cards = drillingHtml(project, packet.design, { rows: packet.rows });
  const byPart = (id) =>
    cards
      .split('<article class="shop-card">')
      .find((card) => card.includes('<h3>' + partCode(packet.rows, id) + ' · '));
  const drawer = byPart(bottom.id);
  const leftWall = packet.design.parts.find((p) => p.key === 'ds0-0L');
  assert.match(drawer, /Part location in the assembled cabinet/);
  assert.equal((drawer.match(/class="glue-zone"/g) ?? []).length, 4);
  assert.ok(drawer.includes(partCode(packet.rows, leftWall.id) + ' · Drawer side L</td><td>bottom edge'));
  assert.ok(byPart(leftWall.id).includes(bottomCode + ' · Drawer bottom'));
  const sides = byPart('pantry:l');
  assert.match(sides, /data-face="inside"/);
  assert.match(sides, /data-face="outside"/);
  assert.match(sides, /Hole pitch · mm centre to centre/);
  assert.match(sides, /Joint clearance<.*Through<.*Bottom/);
  assert.match(byPart('pantry:floor'), /data-face="left edge"/);
  assert.doesNotMatch(
    workshopCards(packet.design, packet.rows, { includeEdge: false }),
    /data-face="left edge"/,
  );
});

test('shelf map resolves deflection and support reactions from the load', () => {
  const free = shelfDeflection(1100, 350, 18, { load: 40, pins: false });
  const stronger = shelfDeflection(1100, 350, 18, { load: 40, pins: false, centre: true });
  assert.equal(free.grid.length, 5);
  assert.ok(free.grid[2][3] > free.grid[2][0]);
  assert.equal(free.grid[2][0], 0);
  assert.ok(stronger.max < free.max);
  assert.ok(stronger.reactions.some((r) => r.column === 3 && r.force > 0));
});
