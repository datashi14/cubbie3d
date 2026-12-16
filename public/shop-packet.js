import { buildProject } from './designer/model.js';
import { workshopCards, workshopTable as table } from './designer/documents.js';
import { reviewCutList } from './cut-list.js';
import { optimize } from './optimizer.js';
import { esc, partCode } from './ui.js';
import { formatLength, getUnits, lengthWithUnit } from './units.js';

const checklist = (items) =>
  '<ul class="shop-checks">' + items.map((text) => '<li>□ ' + esc(text) + '</li>').join('') + '</ul>';
const dimensions = (...sizes) => sizes.map((v) => formatLength(v)).join(' × ') + ' ' + getUnits();

export function prepareShopPacket(project, stock = []) {
  const design = buildProject(project);
  const review = reviewCutList(project, design);
  const rows = review.stale ? review.rows : (project.parts ?? []);
  const plan = optimize(
    rows,
    project.settings,
    stock.filter((row) => row.sourceProjectId !== project.id),
  );
  return { design, rows, plan, review };
}

export function shopPacketHtml(project, packet, drawSheet) {
  const { design, rows, plan } = packet;
  const code = (id) => partCode(rows, id);
  const label = (id, copy) => code(id) + (rows.find((r) => r.id === id)?.qty > 1 ? ' / ' + (copy + 1) : '');
  const cards = workshopCards(design, rows, { onlyDrilled: true, projectName: project.name });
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
      ['ID', 'Part', 'Stock', 'Size', 'Qty', 'Edges T / R / B / L', 'Shop note'],
      rows.map((row) => {
        return [
          code(row.id),
          row.name,
          row.material,
          dimensions(row.width, row.height, ...(row.thickness ? [row.thickness] : [])),
          row.qty ?? 1,
          ['T', 'R', 'B', 'L'].flatMap((edge, index) => {
            if (!row.edges?.[index]) return [];
            const band = row.edgeBands?.[index] || row.band;
            return band ? edge + ' (' + band + ')' : edge;
          }).join(' / ') || '—',
          row.note || '—',
        ];
      }),
    ) +
    '</article>' +
    cuts +
    '<article><h2>Mark, drill and glue</h2><p>Match each card ID to the cut list. Measure from the physical datum marked on each drawing. Dry-fit the mating pieces and confirm hardware-specific drilling against the fitting template.</p>' +
    (cards
      ? '</article>' + cards
      : '<p>This project has no modeled drilling or glue locations.</p></article>') +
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
