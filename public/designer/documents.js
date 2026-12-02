import { footprint, toCutParts } from './model.js';
import { partCode } from '../ui.js';
import { formatLength, getUnits, lengthWithUnit } from '../units.js';

const dimensions = (...lengths) => lengths.map((value) => formatLength(value)).join(' × ') + ' ' + getUnits();

export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const words = {
  en: [
    'Drilling cards',
    'Material',
    'Quantity',
    'Face',
    'Operation',
    'Diameter',
    'Depth',
    'Parts',
    'Stone order',
    'Project',
    'Dimensions',
    'Edge banding',
    'Datum',
  ],
  de: [
    'Bohrkarten',
    'Material',
    'Menge',
    'Fläche',
    'Bearbeitung',
    'Durchmesser',
    'Tiefe',
    'Teile',
    'Steinauftrag',
    'Projekt',
    'Maße',
    'Kantenband',
    'Bezugspunkt',
  ],
  es: [
    'Fichas de taladrado',
    'Material',
    'Cantidad',
    'Cara',
    'Operación',
    'Diámetro',
    'Profundidad',
    'Piezas',
    'Pedido de piedra',
    'Proyecto',
    'Medidas',
    'Cantos',
    'Origen',
  ],
  fr: [
    'Fiches de perçage',
    'Matériau',
    'Quantité',
    'Face',
    'Opération',
    'Diamètre',
    'Profondeur',
    'Pièces',
    'Commande de pierre',
    'Projet',
    'Dimensions',
    'Chants',
    'Origine',
  ],
  pl: [
    'Karty wiercenia',
    'Materiał',
    'Ilość',
    'Strona',
    'Operacja',
    'Średnica',
    'Głębokość',
    'Części',
    'Zamówienie kamienia',
    'Projekt',
    'Wymiary',
    'Okleina',
    'Początek',
  ],
  pt: [
    'Fichas de furação',
    'Material',
    'Quantidade',
    'Face',
    'Operação',
    'Diâmetro',
    'Profundidade',
    'Peças',
    'Pedido de pedra',
    'Projeto',
    'Dimensões',
    'Orla',
    'Origem',
  ],
  ru: [
    'Карты сверления',
    'Материал',
    'Количество',
    'Сторона',
    'Операция',
    'Диаметр',
    'Глубина',
    'Детали',
    'Заказ камня',
    'Проект',
    'Размеры',
    'Кромка',
    'Начало',
  ],
};
export function download(name, content, type = 'text/plain') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const simpleName = (s) =>
  String(s || 'Project')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .slice(0, 80);
export const workshopStyles = `
.workshop-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;border-bottom:1px solid #84918a}
.workshop-card-head h3{margin:.3em 0}
.workshop-card-head p,.workshop-orientation{margin:.45em 0}
.workshop-location{flex:0 0 116px;margin:0 0 5px;text-align:center;font-size:10px}
.workshop-location svg{height:100px;width:100%;display:block}
.shop-card h4{margin:12px 0 4px}
.shop-faces{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:10px 0}
.workshop-face{margin:0;padding:6px;border:1px solid #c5cfca;break-inside:avoid}
.workshop-face:only-child{grid-column:1/-1}
.workshop-face figcaption{font-size:11px}
.workshop-face svg{display:block;width:100%;height:53mm}
.workshop-face:only-child svg{height:71mm}
.shop-card thead{display:table-header-group}
.shop-card table{font-variant-numeric:tabular-nums}
.shop-card th,.shop-card td{padding:3px 5px}
.shop-card h4,.shop-card figcaption{break-after:avoid}
@media print{.shop-card{break-inside:auto;break-before:page}
}

@media screen and (max-width: 480px) {
  article { padding: 12px }
  .shop-faces { grid-template-columns: minmax(0, 1fr) }
  .workshop-card-head { gap: 8px }
  .workshop-location { flex-basis: 78px }
  .shop-card td, .shop-card th { padding: 3px 2px; overflow-wrap: anywhere }
}
`;

export function workshopDocument(title, body, lang = 'en', printButton = false) {
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title><style>
    @page { size: A4 portrait; margin: 13mm }
    * { box-sizing: border-box }
    body { font: 14px system-ui; color: #20362b; margin: 0; background: #f5f5f2 }
    article { max-width: 800px; background: white; margin: 16px auto; padding: 26px; break-before: page }
    article:first-of-type { break-before: auto }
    h1, h2 { margin: .5em 0 }
    h3 { margin-top: 1.5em }
    table { border-collapse: collapse; width: 100%; font-size: 12px }
    td, th { padding: 5px; border-bottom: 1px solid #ccc; text-align: left }
    tr { break-inside: avoid }
    header { position: sticky; top: 0; background: #234838; color: white; padding: 8px 20px }
    button { padding: 8px 16px }
    svg { width: 100%; max-height: 85mm; display: block }
    small { color: #526558 }
    .shop-checks { list-style: none; padding: 0 }
    .shop-checks li { margin: 6px 0 }
    @media print {
      body { background: white; print-color-adjust: exact; -webkit-print-color-adjust: exact }
      article { margin: 0; padding: 0 }
      header { display: none }
    }
    ${workshopStyles}
  </style></head><body>
  ${printButton ? '<header><button onclick="window.print()">Print / Save PDF</button></header>' : ''}
  ${body}</body></html>`;
}

export function printSheet(title, body, lang = 'en') {
  const w = window.open('', '_blank');
  if (!w) throw new Error('Allow a print window for workshop documents.');
  w.opener = null;
  w.document.write(workshopDocument(title, body, lang, true));
  w.document.close();
}

export function previewDrillingCards(title, body, lang) {
  const dialog = document.createElement('dialog');
  dialog.className = 'workshop-preview';
  dialog.setAttribute('aria-labelledby', 'workshop-preview-title');
  dialog.innerHTML = `<header><h2 id="workshop-preview-title">${esc(title)}</h2><div class="actions">
    <button type="button" class="primary" data-print disabled>Print / Save PDF</button>
    <form method="dialog"><button type="submit">Close</button></form></div></header>
    <iframe title="Drilling cards preview"></iframe>`;
  const frame = dialog.querySelector('iframe');
  const print = dialog.querySelector('[data-print]');
  frame.onload = () => {
    print.disabled = false;
  };
  frame.srcdoc = workshopDocument(title, body, lang);
  print.onclick = () => frame.contentWindow.print();
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

export function drillGroups(
  parts,
  { group = true, role = '', onlyDrilled = false, includeEdge = true, individualConnections = false } = {},
) {
  const groups = new Map();
  for (const p of parts) {
    if (role && !p.key.startsWith(role)) continue;
    const hasOtherWork =
      p.ops.length || p.glueRegions?.length || p.glueReferences?.length || p.drillReferences?.size;
    if (onlyDrilled && !p.holes.length && !hasOtherWork) continue;
    if (!includeEdge && p.holes.length && p.holes.every((h) => h.face.includes('edge')) && !hasOtherWork)
      continue;
    const key = group
      ? JSON.stringify([
          p.key.replace(/\d+/g, '#'),
          p.width,
          p.height,
          p.thickness,
          p.material,
          p.edges,
          p.holes,
          p.ops,
          p.axis,
          p.band,
          p.cutouts ?? p.cutout,
          individualConnections &&
          (p.glueRegions?.length ||
            p.glueReferences?.length ||
            p.drillReferences?.size ||
            p.holes.some((h) => h.mateKey))
            ? p.id
            : null,
        ])
      : p.id;
    const item = groups.get(key) ?? { p, instances: [], panels: [] };
    item.instances.push(p.name);
    item.panels.push(p);
    groups.set(key, item);
  }
  return [...groups.values()];
}
export function panelDiagram(p, { card = false } = {}) {
  const scale = Math.min(650 / p.width, 240 / p.height),
    w = p.width * scale,
    h = p.height * scale;
  const point = (x, y) => [x * scale, h - y * scale];
  const guide = (x, y) =>
    '<path d="M0 ' +
    y +
    'H' +
    x +
    'V' +
    h +
    '" fill="none" stroke="#718491" stroke-opacity=".42" stroke-dasharray="2 3"/>';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-22 -20 ' +
    (w + 60) +
    ' ' +
    (h + 48) +
    '" role="img" aria-label="Panel datum drawing"><rect width="' +
    w +
    '" height="' +
    h +
    '" fill="#f5f2e8" stroke="#263b32"/>' +
    (p.glueRegions ?? [])
      .map(
        (r) =>
          '<rect class="glue-zone" x="' +
          r.x * scale +
          '" y="' +
          (h - (r.y + r.height) * scale) +
          '" width="' +
          r.width * scale +
          '" height="' +
          r.height * scale +
          '" fill="#e6d095" fill-opacity=".6" stroke="#8c681a" stroke-dasharray="4 3"/>' +
          (r.number
            ? '<text x="' +
              (r.x + r.width / 2) * scale +
              '" y="' +
              (h - (r.y + r.height / 2) * scale) +
              '" text-anchor="middle" dominant-baseline="central" font-size="9" paint-order="stroke" stroke="#fff" stroke-width="2">G' +
              r.number +
              '</text>'
            : ''),
      )
      .join('') +
    (p.cutouts ?? (p.cutout ? [p.cutout] : []))
      .map(
        (c) =>
          '<rect x="' +
          c.x * scale +
          '" y="' +
          (p.height - c.z - c.depth) * scale +
          '" width="' +
          c.width * scale +
          '" height="' +
          c.depth * scale +
          '" fill="none" stroke="#ba691f"/>',
      )
      .join('') +
    (p.holes ?? [])
      .map((v, i) => {
        let x = v.x,
          y = v.y;
        if (v.face === 'left edge') {
          x = 0;
        } else if (v.face === 'right edge') {
          x = p.width;
        } else if (v.face === 'bottom edge') {
          x = v.y;
          y = 0;
        } else if (v.face === 'top edge') {
          x = v.y;
          y = p.height;
        }
        const [cx, cy] = point(x, y);
        return (
          (card ? guide(cx, cy) : '') +
          '<circle cx="' +
          cx +
          '" cy="' +
          cy +
          '" r="' +
          Math.max(2, (v.diam * scale) / 2) +
          '" fill="' +
          (v.face.includes('edge') ? '#b06b2c' : '#326550') +
          '"/><text x="' +
          (cx + 5) +
          '" y="' +
          (cy - 3) +
          '" font-size="9" paint-order="stroke" stroke="white" stroke-width="2">' +
          (v.number ?? i + 1) +
          '</text>'
        );
      })
      .join('') +
    '<text x="0" y="' +
    (h + 15) +
    '" font-size="11">0,0</text><text x="' +
    w / 2 +
    '" y="' +
    (h + 15) +
    '" text-anchor="middle" font-size="11">' +
    lengthWithUnit(p.width) +
    '</text><text transform="translate(' +
    (w + 16) +
    ' ' +
    h / 2 +
    ') rotate(-90)" text-anchor="middle" font-size="11">' +
    lengthWithUnit(p.height) +
    '</text></svg>'
  );
}
export function workshopRows(project, data) {
  const generated = new Map(toCutParts(data).map((row) => [row.id, row]));
  const rows = [];
  for (const row of project.parts ?? []) {
    if (!row.moduleId) rows.push(row);
    else if (generated.has(row.id)) {
      rows.push(generated.get(row.id));
      generated.delete(row.id);
    }
  }
  return [...rows, ...generated.values()];
}

export const workshopTable = (head, rows) =>
  '<table><thead><tr>' +
  head.map((v) => '<th scope="col">' + esc(v) + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((row) => '<tr>' + row.map((v) => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') +
  '</tbody></table>';

const isEdge = (face) => face.endsWith(' edge');
const edgeLabels = ['Top', 'Right', 'Bottom', 'Left'];
const datums = {
  zy: ['rear', 'front', 'bottom', 'top'],
  xz: ['left', 'right', 'rear', 'front'],
  xy: ['left', 'right', 'bottom', 'top'],
};
const axes = (p) => datums[p.axis] ?? datums.xy;

function drawingFace(p, face, holes, glueRegions) {
  const edge = isEdge(face);
  const [left, right, lower, upper] = axes(p);
  const horizontalEdge = face === 'top edge' || face === 'bottom edge';
  const edgeName = { 'left edge': left, 'right edge': right, 'bottom edge': lower, 'top edge': upper }[face];
  const datum = edge
    ? 'X across thickness, Y from ' +
      (horizontalEdge ? left : lower) +
      ' toward ' +
      (horizontalEdge ? right : upper) +
      '.'
    : '0,0 at the ' + left + ' / ' + lower + ' corner. X toward ' + right + ', Y toward ' + upper + '.';
  const sketch = edge
    ? {
        width: p.thickness,
        height: horizontalEdge ? p.width : p.height,
        holes: holes.map((h) => ({ ...h, face: 'edge section' })),
      }
    : { ...p, holes, glueRegions };
  return (
    '<figure class="workshop-face" data-face="' +
    esc(face) +
    '"><figcaption><strong>' +
    esc(edge && edgeName + ' edge' !== face ? face + ' (' + edgeName + ')' : face) +
    '</strong> · ' +
    esc(datum) +
    '</figcaption>' +
    panelDiagram(sketch, { card: true }) +
    '</figure>'
  );
}

function assemblyDiagram(model, partIds, mateIds) {
  const solids = (model?.solids ?? []).filter((s) => s.panelId && !s.decorative);
  if (!solids.some((s) => partIds.has(s.panelId))) return '';
  const project = (x, y, z) => [x - z * 0.42, -y + z * 0.28];
  const boxes = solids.map((s) => {
    const { x, y, z, w, h, d } = s;
    const corners = [
      [x, y, z + d],
      [x + w, y, z + d],
      [x + w, y + h, z + d],
      [x, y + h, z + d],
      [x, y, z],
      [x + w, y, z],
      [x + w, y + h, z],
      [x, y + h, z],
    ].map((xyz) => project(...xyz));
    const layer = partIds.has(s.panelId) ? 2 : mateIds.has(s.panelId) ? 1 : 0;
    return { corners, layer };
  });
  const points = boxes.flatMap((b) => b.corners);
  const minX = Math.min(...points.map(([x]) => x)),
    minY = Math.min(...points.map(([, y]) => y));
  const w = Math.max(...points.map(([x]) => x)) - minX,
    h = Math.max(...points.map(([, y]) => y)) - minY;
  const diagram = boxes
    .sort((a, b) => a.layer - b.layer)
    .map(({ corners, layer }) => {
      const color = ['#9ea9a5', '#955a14', '#155c82'][layer];
      const paths = [
        [0, 1, 2, 3, 0],
        [4, 5, 6, 7, 4],
        [0, 4],
        [1, 5],
        [2, 6],
        [3, 7],
      ];
      return (
        '<g fill="none" stroke="' +
        color +
        '" stroke-width="' +
        (layer ? 1.65 : 0.65) +
        '">' +
        paths
          .map(
            (indexes) =>
              '<polyline vector-effect="non-scaling-stroke" points="' +
              indexes.map((i) => corners[i].join(',')).join(' ') +
              '"/>',
          )
          .join('') +
        '</g>'
      );
    })
    .join('');
  return (
    '<figure class="workshop-location"><svg viewBox="' +
    [minX - 20, minY - 20, w + 40, h + 40].join(' ') +
    '" role="img" aria-label="Part location in the assembled cabinet">' +
    diagram +
    '</svg><figcaption>Blue · card part' +
    (mateIds.size ? ' · Amber · connected parts' : '') +
    '</figcaption></figure>'
  );
}

function pitchRows(holes) {
  const rows = [];
  for (const axis of ['x', 'y']) {
    const cross = axis === 'x' ? 'y' : 'x';
    const lines = new Map();
    for (const h of holes) {
      const key = JSON.stringify([h.face, h.kind, h.diam, h.depth, h[cross]]);
      const line = lines.get(key) ?? [];
      line.push(h);
      lines.set(key, line);
    }
    for (const line of lines.values()) {
      if (line.length < 2) continue;
      line.sort((a, b) => a[axis] - b[axis]);
      const distances = line.slice(1).map((h, i) => h[axis] - line[i][axis]);
      if (distances.some((d) => d < 0.001)) continue;
      rows.push([
        line[0].face,
        line[0].kind,
        line.map((h) => h.number).join(' → '),
        axis.toUpperCase(),
        distances.map((d) => formatLength(d)).join(' / '),
      ]);
    }
  }
  return rows;
}

export function workshopCards(data, rows, opts = {}) {
  const l = words[opts.lang] ?? words.en;
  const labels = new Map(data.parts.map((p) => [p.id, partCode(rows, p.id)]));
  const parts = new Map(data.parts.map((p) => [p.id, p]));
  const locations = new Map(data.modules.map((entry) => [entry.m.id, entry]));
  const incoming = new Map();
  const incomingDrill = new Map();
  const glue = new Map();
  const mateLabel = (id) => (labels.get(id) ?? '') + ' · ' + parts.get(id).label;

  for (const p of data.parts) {
    for (const h of p.holes) {
      if (opts.includeEdge === false && isEdge(h.face)) continue;
      const id = p.moduleId + ':' + h.mateKey;
      if (!parts.has(id)) continue;
      const refs = incomingDrill.get(id) ?? new Map();
      const operations = refs.get(p.id) ?? new Set();
      operations.add(h.kind);
      refs.set(p.id, operations);
      incomingDrill.set(id, refs);
    }
    const valid = (p.glueRegions ?? []).filter((r) => {
      const mate = parts.get(p.moduleId + ':' + r.mateKey);
      return mate && ![p, mate].some((panel) => panel.ops.some((op) => op.kind === 'Edited face'));
    });
    glue.set(p.id, valid);
    for (const region of valid) {
      const id = p.moduleId + ':' + region.mateKey;
      const refs = incoming.get(id) ?? [];
      refs.push({ id: p.id, face: region.mateFace, label: region.label });
      incoming.set(id, refs);
    }
  }
  const cards = drillGroups(
    data.parts.map((p) => ({
      ...p,
      glueRegions: glue.get(p.id),
      glueReferences: incoming.get(p.id) ?? [],
      drillReferences: incomingDrill.get(p.id),
    })),
    { ...opts, individualConnections: true },
  );
  return cards
    .map(({ p, panels }, index) => {
      const units = getUnits();
      const holes = p.holes
        .map((h, i) => ({ ...h, number: i + 1 }))
        .filter((h) => opts.includeEdge !== false || !isEdge(h.face));
      const faces = new Map();
      for (const hole of holes) {
        const list = faces.get(hole.face) ?? [];
        list.push(hole);
        faces.set(hole.face, list);
      }
      for (const r of p.glueRegions) if (!faces.has(r.face)) faces.set(r.face, []);
      if (!faces.size) faces.set('Panel outline', []);
      const mateIds = new Set();
      const connections = new Map();
      for (const panel of panels) {
        for (const operation of [...holes, ...panel.glueRegions]) {
          const id = panel.moduleId + ':' + operation.mateKey;
          if (parts.has(id)) mateIds.add(id);
        }
        for (const ref of panel.glueReferences) {
          mateIds.add(ref.id);
          connections.set(ref.id, [mateLabel(ref.id), ref.face ?? 'Contact face', ref.label]);
        }
        for (const [id, kinds] of panel.drillReferences ?? []) {
          if (mateIds.has(id)) continue;
          mateIds.add(id);
          connections.set(id, [mateLabel(id), 'See mating card', [...kinds].join(', ')]);
        }
      }
      const pitches = pitchRows(holes);
      const edgeBand = edgeLabels.filter((_, i) => p.edges[i]).join(' / ') || '—';
      const [left, right, lower, upper] = axes(p);
      const marks = holes.map((h) => {
        const id = p.moduleId + ':' + h.mateKey;
        const stop = h.depth >= p.thickness && !isEdge(h.face) ? 'Through' : formatLength(h.depth);
        return [
          h.number,
          h.face,
          h.kind,
          formatLength(h.x),
          formatLength(h.y),
          formatLength(h.diam),
          stop,
          parts.has(id) ? mateLabel(id) : '—',
        ];
      });
      return (
        '<article class="shop-card"><small>' +
        esc(opts.projectName ?? 'Cubbie3D') +
        ' · ' +
        (index + 1) +
        ' / ' +
        cards.length +
        '</small><div class="workshop-card-head"><div><h3>' +
        esc(panels.map((panel) => labels.get(panel.id)).join(', ')) +
        ' · ' +
        esc(p.label) +
        '</h3><p>' +
        esc(
          [...new Set(panels.map((panel) => locations.get(panel.moduleId)?.m.name ?? panel.name))].join(', '),
        ) +
        '</p><p>' +
        esc(p.material) +
        ' · ' +
        dimensions(p.width, p.height, p.thickness) +
        ' · ' +
        l[2] +
        ' ' +
        panels.length +
        '</p><p>' +
        l[11] +
        ' · ' +
        esc(edgeBand) +
        '</p></div>' +
        assemblyDiagram(locations.get(p.moduleId), new Set(panels.map((panel) => panel.id)), mateIds) +
        '</div><p class="workshop-orientation">Drawing order · Left = ' +
        left +
        ' · Right = ' +
        right +
        ' · Bottom = ' +
        lower +
        ' · Top = ' +
        upper +
        '. Use the labeled physical edges on either face.</p>' +
        '<div class="shop-faces">' +
        [...faces]
          .map(([face, bores]) =>
            drawingFace(
              p,
              face,
              bores,
              p.glueRegions.map((r, i) => ({ ...r, number: i + 1 })).filter((r) => r.face === face),
            ),
          )
          .join('') +
        '</div>' +
        (marks.length
          ? '<h4>Drill marks · ' +
            units +
            '</h4>' +
            workshopTable(['#', l[3], l[4], 'X', 'Y', 'Ø', l[6], 'Connects to'], marks)
          : '') +
        (pitches.length
          ? '<h4>Hole pitch · ' +
            units +
            ' centre to centre</h4>' +
            workshopTable([l[3], l[4], 'Marks', 'Axis', 'Spacing'], pitches)
          : '') +
        (p.glueRegions.length
          ? '<h4>Glue or laminate on the shaded contact areas</h4>' +
            workshopTable(
              ['Zone', 'Face', 'Start X × Y', 'Size X × Y', 'Mating piece', 'Mating face'],
              p.glueRegions.map((r, i) => [
                'G' + (i + 1),
                r.face,
                dimensions(r.x, r.y),
                dimensions(r.width, r.height),
                mateLabel(p.moduleId + ':' + r.mateKey),
                r.mateFace ?? 'Contact face',
              ]),
            )
          : '') +
        (connections.size
          ? '<h4>Mating pieces</h4>' +
            workshopTable(['Part', 'Face / reference', 'Connection'], [...connections.values()])
          : '') +
        p.ops.map((op) => '<p><strong>' + esc(op.kind) + '</strong> · ' + esc(op.note) + '</p>').join('') +
        '</article>'
      );
    })
    .join('');
}
export function drillingHtml(project, data, opts = {}) {
  const l = words[opts.lang] ?? words.en;
  const rows = opts.rows ?? workshopRows(project, data);
  const listed = new Set(data.parts.map((p) => p.id));
  const hardware = new Map();
  for (const item of data.hardware ?? []) hardware.set(item.name, (hardware.get(item.name) ?? 0) + item.qty);
  return (
    '<article><small>Cubbie3D</small><h1>' +
    esc(project.name) +
    '</h1><h2>' +
    l[0] +
    '</h2><p>Use the numbered marks with the coordinate table. Measure from the labeled physical datum. ' +
    'Glue only at the shaded areas. Confirm hardware-specific drilling against the fitting template. Drawings are schematic.</p>' +
    '<ul>' +
    data.modules
      .map(({ m }) => '<li>' + esc(m.name) + ' · ' + dimensions(m.width, m.height, m.depth) + '</li>')
      .join('') +
    '</ul>' +
    '<h3>' +
    l[7] +
    '</h3>' +
    workshopTable(
      ['ID', l[7], l[1], l[10], l[2]],
      rows
        .filter((row) => listed.has(row.id))
        .map((row) => [
          partCode(rows, row.id),
          row.name,
          row.material,
          dimensions(row.width, row.height, row.thickness),
          row.qty ?? 1,
        ]),
    ) +
    (hardware.size ? '<h3>Hardware</h3>' + workshopTable(['Fitting', l[2]], [...hardware]) : '') +
    '</article>' +
    workshopCards(data, rows, { ...opts, projectName: project.name })
  );
}
export function stoneHtml(project, data, lang = 'en') {
  const l = words[lang] ?? words.en;
  return data.bought
    .filter((p) => p.material === 'Stone')
    .map(
      (p) =>
        '<article><small>' +
        esc(project.name) +
        ' / ' +
        l[8] +
        '</small><h2>' +
        esc(p.name) +
        '</h2><p>' +
        esc(data.modules.find((x) => x.m.id === p.moduleId)?.m.name) +
        ' · ' +
        dimensions(p.width, p.height, p.thickness) +
        '</p>' +
        panelDiagram(p) +
        '<p>' +
        l[12] +
        ' · Rear left corner, top view</p>' +
        (p.cutouts ?? (p.cutout ? [p.cutout] : []))
          .map(
            (c) =>
              '<p>Cutout X ' +
              formatLength(c.x) +
              ' / Z ' +
              formatLength(c.z) +
              ' · ' +
              dimensions(c.width, c.depth) +
              '</p><p>Verify the supplied sink or hob template and its corner radii.</p>',
          )
          .join('') +
        '</article>',
    )
    .join('');
}
export function notchPoints(panel, depth = 100) {
  const w = Math.max(panel.notch.width + 10, Math.min(panel.width, depth)),
    h = panel.height,
    n = panel.notch;
  const ps = [
    [0, 0],
    [w, 0],
  ];
  const slots = panel.notches ?? [{ bottom: h - n.height, top: h, depth: n.width }];
  for (const s of [...slots].sort((a, b) => a.bottom - b.bottom)) {
    if (s.bottom < 0 || s.top > h || s.bottom >= s.top) continue;
    ps.push([w, s.bottom], [w - s.depth, s.bottom], [w - s.depth, s.top]);
    if (s.top < h) ps.push([w, s.top]);
  }
  if (ps.at(-1)[1] < h) ps.push([w, h]);
  return [...ps, [0, h]];
}
export function routerFile(panel, format = 'svg', depth = 100) {
  const pts = notchPoints(panel, depth);
  if (format === 'dxf') {
    const lines = [
      '999',
      'Cubbie3D: contour coordinates in millimetres',
      '0',
      'SECTION',
      '2',
      'HEADER',
      '9',
      '$ACADVER',
      '1',
      'AC1009',
      '0',
      'ENDSEC',
      '0',
      'SECTION',
      '2',
      'ENTITIES',
    ];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      lines.push(
        '0',
        'LINE',
        '8',
        'CONTOUR',
        '10',
        a[0],
        '20',
        a[1],
        '30',
        0,
        '11',
        b[0],
        '21',
        b[1],
        '31',
        0,
      );
    }
    return [...lines, '0', 'ENDSEC', '0', 'EOF'].join('\r\n') + '\r\n';
  }
  const w = pts[1][0],
    h = panel.height;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    'mm" height="' +
    h +
    'mm" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '"><title>' +
    esc(panel.name) +
    '</title><polygon points="' +
    pts.map(([x, y]) => x + ',' + (h - y)).join(' ') +
    '" fill="none" stroke="black" stroke-width="0.15"/></svg>'
  );
}
export function elevationSvg(project, data, angle = 0, note = '') {
  const ms = data.modules.filter(({ m }) => m.angle === angle);
  const horizontal = (m) => (angle % 180 === 0 ? m.x : m.z),
    reverse = [90, 180].includes(angle);
  const min = Math.min(0, ...ms.map(({ m }) => horizontal(m))),
    max = Math.max(400, ...ms.map(({ m }) => horizontal(m) + m.width));
  const h = Math.max(
    400,
    ...ms.map(({ m }) => m.y + m.height + m.topBox + (m.worktop === 'none' ? 0 : m.topThickness)),
  );
  const pad = Math.max(100, (max - min) / 18),
    font = pad * 0.21;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    [-pad, -pad, max - min + 2 * pad, h + 2.5 * pad].join(' ') +
    '"><title>' +
    esc(project.name) +
    ' elevation</title><rect x="' +
    -pad +
    '" y="' +
    -pad +
    '" width="100%" height="100%" fill="white"/><g font-family="sans-serif" font-size="' +
    font +
    '" fill="#32463a">' +
    ms
      .map(({ m, solids }) => {
        const x = reverse ? max - horizontal(m) - m.width : horizontal(m) - min,
          y = h - m.y - m.height;
        return (
          '<g><rect x="' +
          x +
          '" y="' +
          y +
          '" width="' +
          m.width +
          '" height="' +
          m.height +
          '" fill="#e9e7dc" stroke="#344b3a" stroke-width="2"/>' +
          solids
            .filter(
              (s) => ['front', 'top', 'plinth', 'appliance'].includes(s.kind) && !s.motion?.pantryDrawer,
            )
            .map(
              (s) =>
                '<rect x="' +
                (x + s.x) +
                '" y="' +
                (h - m.y - s.y - s.h) +
                '" width="' +
                s.w +
                '" height="' +
                s.h +
                '" fill="' +
                esc(s.color) +
                '" stroke="#344b3a" stroke-width="1.5"/>',
            )
            .join('') +
          '<text text-anchor="middle" x="' +
          (x + m.width / 2) +
          '" y="' +
          (y - 12) +
          '">' +
          formatLength(m.width) +
          ' × ' +
          formatLength(m.height) +
          '</text><text text-anchor="middle" x="' +
          (x + m.width / 2) +
          '" y="' +
          (h - m.y + font * 1.3) +
          '">' +
          esc(m.name) +
          '</text></g>'
        );
      })
      .join('') +
    '<text x="0" y="' +
    (h + pad) +
    '">' +
    esc(note || project.name) +
    ' · ' +
    getUnits() +
    '</text></g></svg>'
  );
}
export function saveFile(project, suffix, data, type) {
  download(simpleName(project.name) + '-' + suffix, data, type);
}
