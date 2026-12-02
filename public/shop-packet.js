import { buildProject, toCutParts } from './designer/model.js';
import { panelDiagram } from './designer/documents.js';
import { optimize } from './optimizer.js';
import { esc, partCode } from './ui.js';
import { formatLength, getUnits, lengthWithUnit } from './units.js';

const table = (head, rows) =>
  '<table><thead><tr>' +
  head.map((v) => '<th>' + esc(v) + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((row) => '<tr>' + row.map((v) => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') +
  '</tbody></table>';
const checklist = (items) =>
  '<ul class="shop-checks">' + items.map((text) => '<li>□ ' + esc(text) + '</li>').join('') + '</ul>';
const dimensions = (...sizes) => sizes.map((v) => formatLength(v)).join(' × ') + ' ' + getUnits();

export function prepareShopPacket(project, stock = []) {
  const design = buildProject(project);
  const generated = new Map(toCutParts(design).map((row) => [row.id, row]));
  const rows = [];
  for (const row of project.parts) {
    if (!row.moduleId) rows.push(row);
    else if (generated.has(row.id)) {
      rows.push(generated.get(row.id));
      generated.delete(row.id);
    }
  }
  rows.push(...generated.values());
  const plan = optimize(
    rows,
    project.settings,
    stock.filter((row) => row.sourceProjectId !== project.id),
  );
  return { design, rows, plan };
}

export function shopPacketHtml(project, packet, drawSheet) {
  const { design, rows, plan } = packet;
  const code = (id) => partCode(rows, id);
  const label = (id, copy) => code(id) + (rows.find((r) => r.id === id)?.qty > 1 ? ' / ' + (copy + 1) : '');
  const panelsById = new Map(design.parts.map((p) => [p.id, p]));
  const machining = design.parts
    .map((p) => {
      if (!p.glueRegions) return p;
      const glueRegions = p.glueRegions.filter((region) => {
        const mate = panelsById.get(p.moduleId + ':' + region.mateKey);
        return mate && !mate.ops.some((op) => op.kind === 'Edited face');
      });
      return { ...p, glueRegions };
    })
    .filter((p) => p.holes.length || p.ops.length || p.glueRegions?.length);
  const mountFace = (face) => (face.includes('edge') ? 'Edges' : face);
  const groups = new Map();
  for (const p of machining) {
    const fingerprint = JSON.stringify([
      p.width,
      p.height,
      p.thickness,
      p.material,
      p.holes,
      p.ops,
      p.glueRegions,
      p.cutout,
      p.cutouts,
      p.glueRegions?.length ? p.id : null,
    ]);
    const group = groups.get(fingerprint) ?? [];
    group.push(p);
    groups.set(fingerprint, group);
  }
  const cards = [...groups.values()].map((parts) => {
    const p = parts[0],
      faces = new Map();
    for (const [i, hole] of p.holes.entries()) {
      const face = mountFace(hole.face),
        values = faces.get(face) ?? [];
      values.push({ ...hole, number: i + 1 });
      faces.set(face, values);
    }
    for (const region of p.glueRegions ?? []) if (!faces.has(region.face)) faces.set(region.face, []);
    if (!faces.size) faces.set('Panel face', []);
    const ids = parts.map((part) => code(part.id));
    const map = [...faces]
      .map(
        ([face, holes]) =>
          '<figure><figcaption>' +
          esc(face) +
          '</figcaption>' +
          panelDiagram({ ...p, holes, glueRegions: p.glueRegions?.filter((r) => r.face === face) }) +
          '</figure>',
      )
      .join('');
    const mates = (p.glueRegions ?? []).map((r) => {
      const mate = panelsById.get(p.moduleId + ':' + r.mateKey);
      return [
        r.face,
        dimensions(r.x, r.y),
        dimensions(r.width, r.height),
        mate ? code(mate.id) + ' · ' + mate.label : r.label,
      ];
    });
    return (
      '<section class="shop-card"><h3>' +
      ids.join(', ') +
      ' · ' +
      esc(p.label) +
      '</h3><p>' +
      esc(p.material) +
      ' · ' +
      dimensions(p.width, p.height, p.thickness) +
      '</p><div class="shop-faces">' +
      map +
      '</div>' +
      (p.holes.length
        ? table(
            ['Mark', 'Face / edge', 'Operation', 'X', 'Y', 'Ø', 'Depth'],
            p.holes.map((h, i) => [
              i + 1,
              h.face,
              h.kind,
              ...[h.x, h.y, h.diam, h.depth].map((v) => formatLength(v)),
            ]),
          )
        : '') +
      (mates.length
        ? '<h4>Glue or laminate on the shaded contact areas</h4>' +
          table(['Face', 'Start X × Y', 'Width × length', 'Mating piece'], mates) +
          '<p>Dry-fit first. Use adhesive compatible with both unfinished mating surfaces and the specified joint.</p>'
        : '') +
      p.ops.map((o) => '<p><strong>' + esc(o.kind) + '</strong> · ' + esc(o.note) + '</p>').join('') +
      '</section>'
    );
  });
  const cuts = plan.sheets
    .map(
      (sheet, i) =>
        '<article><h2>Cut ' +
        (sheet.stockKind === 'offcut' ? 'offcut' : 'sheet') +
        ' ' +
        (i + 1) +
        '</h2><p>' +
        esc(sheet.material) +
        ' · ' +
        dimensions(sheet.width, sheet.height) +
        (sheet.thickness ? ' · ' + lengthWithUnit(sheet.thickness) + ' thick' : '') +
        '</p>' +
        drawSheet(sheet, rows, null, project.keptOffcuts, i, true) +
        '<p>Trim ' +
        lengthWithUnit(project.settings?.margin ?? 10) +
        ' at the perimeter first. Saw kerf ' +
        lengthWithUnit(project.settings?.kerf ?? 3.2) +
        '. Coordinates are from the top-left of the original blank on this map. Place the kerf beyond the marked line toward increasing X or Y.</p>' +
        table(
          ['Cut', 'For part', 'Line', 'From → to on other axis'],
          sheet.passes.map((pass, j) => [
            j + 1,
            label(pass.partId, pass.copy),
            pass.axis + ' ' + lengthWithUnit(pass.at),
            formatLength(pass.from) + ' → ' + lengthWithUnit(pass.to),
          ]),
        ) +
        '</article>',
    )
    .join('');
  const issues = [
    ...design.warnings.map((w) => w.text),
    ...plan.invalid.map((v) => v.name + ' · ' + v.reason),
    ...new Set(plan.unplaced.map((v) => v.name + ' · unplaced')),
  ];
  const hardware = new Map();
  for (const row of design.hardware) hardware.set(row.name, (hardware.get(row.name) ?? 0) + row.qty);
  const stockLine =
    plan.newSheets +
    ' new sheets · ' +
    (plan.fullSheets - plan.newSheets) +
    ' full sheets from stock · ' +
    plan.offcutsUsed +
    ' offcuts';
  return (
    '<article><small>Cubbie3D</small><h1>' +
    esc(project.name) +
    '</h1><h2>Shop packet</h2><p>' +
    stockLine +
    ' · ' +
    plan.placed +
    ' pieces placed</p>' +
    (issues.length ? '<h3>Review before machining</h3>' + checklist(issues) : '') +
    checklist([
      'Check stock and the saw setup. Mark each piece with its part ID and room-facing orientation.',
      'Transfer the numbered drilling marks to the correct face. Test hardware-specific dimensions on scrap.',
      'Dry-fit the case and the drawers. Check doors, drawer travel and clearances before finishing.',
      'Apply adhesive at the specified contacts, and use the shown fasteners and fittings.',
    ]) +
    '<h3>Parts to cut</h3>' +
    table(
      ['ID', 'Part', 'Stock', 'Size', 'Qty', 'Edges T / R / B / L'],
      rows.map((row) => [
        code(row.id),
        row.name,
        row.material,
        dimensions(row.width, row.height, ...(row.thickness ? [row.thickness] : [])),
        row.qty ?? 1,
        ['T', 'R', 'B', 'L'].filter((_, index) => row.edges?.[index]).join(' / ') || '—',
      ]),
    ) +
    '</article>' +
    cuts +
    '<article><h2>Mark, drill and glue</h2><p>Face diagrams show 0,0 at lower left. Mark the inside and outside first. For edge bores, use X across thickness and Y along the edge. Dimensions are in ' +
    getUnits() +
    '. Match each ID to the cut list. Follow the purchased hardware template for final mounting holes.</p>' +
    (cards.join('') || '<p>This project has no modeled drilling or glue locations.</p>') +
    '</article>' +
    '<article><h2>Dry-fit and assemble</h2>' +
    checklist([
      'Assemble the carcass and check it for square. Fit the back and fixed members.',
      'Assemble drawer boxes. Fit the slides and test each drawer before fitting pulls or door hardware.',
      'Fit the shelves and doors. Check the final opening clearances and complete the installation.',
    ]) +
    (hardware.size ? '<h3>Hardware to set aside</h3>' + table(['Fitting', 'Qty'], [...hardware]) : '') +
    '</article>'
  );
}
