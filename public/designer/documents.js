import { footprint } from './model.js';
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
export function printSheet(title, body, lang = 'en') {
  const w = window.open('', '_blank');
  if (!w) throw new Error('Allow a print window for workshop documents.');
  w.opener = null;
  w.document.write(
    '<!doctype html><html lang="' +
      esc(lang) +
      '"><head><meta charset="utf-8"><title>' +
      esc(title) +
      '</title><style>@page{size:A4 portrait;margin:13mm}*{box-sizing:border-box}body{font:14px system-ui;color:#20362b;margin:0;background:#f5f5f2}article{max-width:800px;background:white;margin:16px auto;padding:26px;break-before:page}article:first-child{break-before:auto}h1,h2{margin:.5em 0}h3{margin-top:1.5em}table{border-collapse:collapse;width:100%;font-size:12px}td,th{padding:5px;border-bottom:1px solid #ccc;text-align:left}tr{break-inside:avoid}header{position:sticky;top:0;background:#234838;color:white;padding:8px 20px}button{padding:8px 16px}svg{width:100%;max-height:85mm;display:block}small{color:#526558}@media print{body{background:white}article{margin:0;padding:0}header{display:none}}.shop-card{break-inside:avoid;margin:1.2rem 0;border-top:1px solid #777}.shop-card h4{margin:9px 0 4px}.shop-faces{display:flex;flex-wrap:wrap;gap:8px}.shop-faces figure{width:calc(50% - 8px);margin:0}.shop-faces svg{max-height:40mm}.shop-checks{list-style:none;padding:0}.shop-checks li{margin:6px 0}</style></head><body><header><button onclick="window.print()">Print / Save PDF</button></header>' +
      body +
      '</body></html>',
  );
  w.document.close();
}
export function drillGroups(
  parts,
  { group = true, role = '', onlyDrilled = false, includeEdge = true } = {},
) {
  const groups = new Map();
  for (const p of parts) {
    if (role && !p.key.startsWith(role)) continue;
    if (onlyDrilled && !p.holes.length && !p.ops.length) continue;
    if (!includeEdge && p.holes.length && p.holes.every((h) => h.face.includes('edge')) && !p.ops.length)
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
        ])
      : p.id;
    const item = groups.get(key) ?? { p, instances: [] };
    item.instances.push(p.name);
    groups.set(key, item);
  }
  return [...groups.values()];
}
export function panelDiagram(p) {
  const scale = Math.min(650 / p.width, 240 / p.height),
    w = p.width * scale,
    h = p.height * scale;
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
          '" fill="#e6d095" fill-opacity=".6" stroke="#8c681a" stroke-dasharray="4 3"/>',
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
        return (
          '<circle cx="' +
          x * scale +
          '" cy="' +
          (h - y * scale) +
          '" r="' +
          Math.max(2, (v.diam * scale) / 2) +
          '" fill="' +
          (v.face.includes('edge') ? '#b06b2c' : '#326550') +
          '"/><text x="' +
          (x * scale + 4) +
          '" y="' +
          (h - y * scale - 2) +
          '" font-size="10">' +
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
export function drillingHtml(project, data, opts = {}) {
  const l = words[opts.lang] ?? words.en,
    groups = drillGroups(data.parts, opts);
  const intro =
    '<article><small>Cubbie3D / ' +
    l[9] +
    '</small><h1>' +
    esc(project.name) +
    '</h1><h2>' +
    l[0] +
    '</h2><p>' +
    groups.length +
    ' ' +
    l[7] +
    ' · ' +
    getUnits() +
    '</p><p>Face coordinates use the panel axes shown. For edge bores X is measured across thickness and Y along the edge. Set up a test piece for purchased fittings.</p><ul>' +
    data.modules
      .map((x) => '<li>' + esc(x.m.name) + ' · ' + dimensions(x.m.width, x.m.height, x.m.depth) + '</li>')
      .join('') +
    '</ul></article>';
  return (
    intro +
    groups
      .map(
        ({ p, instances }) =>
          '<article><small>' +
          esc(project.name) +
          ' / ' +
          l[0] +
          '</small><h2>' +
          esc(p.label) +
          '</h2><p>' +
          esc([...new Set(instances)].join(', ')) +
          '</p><p>' +
          l[1] +
          ' · ' +
          esc(p.material) +
          '　' +
          l[10] +
          ' · ' +
          dimensions(p.width, p.height, p.thickness) +
          '　' +
          l[2] +
          ' · ' +
          instances.length +
          '</p>' +
          panelDiagram(p) +
          '<p>' +
          l[11] +
          ' · ' +
          p.edges.map((x, i) => (x ? ['T', 'R', 'B', 'L'][i] : '–')).join(' ') +
          '</p><table><tr>' +
          ['#', l[3], l[4], 'X', 'Y', 'Ø', l[6]].map((x) => '<th>' + x + '</th>').join('') +
          '</tr>' +
          p.holes
            .map(
              (v, i) =>
                '<tr>' +
                [i + 1, v.face, v.kind, ...[v.x, v.y, v.diam, v.depth].map((value) => formatLength(value))]
                  .map((x) => '<td>' + esc(x) + '</td>')
                  .join('') +
                '</tr>',
            )
            .join('') +
          '</table>' +
          p.ops.map((v) => '<p>' + esc(v.kind) + ' · ' + esc(v.note) + '</p>').join('') +
          '</article>',
      )
      .join('')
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
