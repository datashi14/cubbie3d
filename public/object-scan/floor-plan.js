import {badgePosition, itemColors} from './room-map.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const format = new Intl.NumberFormat(undefined, {maximumFractionDigits: 0});

function svgElement(tag, attributes, label) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (label) element.textContent = label;
  return element;
}

export function floorPlanDrawing(plan, items = [], legend = false) {
  const min = [0, 1].map(i => Math.min(...plan.outline.map(p => p[i])));
  const max = [0, 1].map(i => Math.max(...plan.outline.map(p => p[i])));
  const scale = 510 / Math.max(max[0] - min[0], max[1] - min[1]);
  const place = ([x, y]) => [(x - min[0])*scale + 92, (max[1] - y)*scale + 62];
  const points = plan.outline.map(place);
  const width = (max[0] - min[0])*scale + 184;
  const planHeight = (max[1] - min[1])*scale + 124;
  const active = items.flatMap((item, i) => item.error ? [] : [{item, i}]);
  const columns = width >= 530 ? 2 : 1;
  const height = planHeight + (legend && active.length ? 24 + 19*Math.ceil(active.length/columns) : 0);
  const svg = svgElement('svg', {
    xmlns: SVG_NS, viewBox: `0 0 ${width} ${height}`, role: 'img',
    'aria-label': 'Room floor plan with estimated wall lengths in millimetres',
  });
  svg.append(svgElement('rect', {width, height, fill: '#f5f8f5', rx: 9}));
  svg.append(svgElement('polygon', {
    points: points.map(point => point.join(',')).join(' '),
    fill: '#dfebe2', stroke: '#265749', 'stroke-width': 3, 'stroke-linejoin': 'round',
  }));

  const badges = [];
  items.forEach((item, i) => {
    if (item.error) return;
    let label;
    if (item.originMm) {
      const [x, , z] = item.originMm;
      const [left, top] = place([x, z + item.depthMm]);
      const width = item.widthMm * scale, height = item.depthMm * scale;
      const color = itemColors[item.kind] ?? itemColors.other;
      svg.append(svgElement('rect', {x: left, y: top, width, height,
        fill: `rgb(${color.join(',')})`, 'fill-opacity': .63, stroke: '#395a50', rx: 2}));
      label = [left + width/2, top + height/2];
    } else {
      const [ax, ay] = points[item.wall], [bx, by] = points[(item.wall + 1) % points.length];
      const wallLength = plan.wallsMm[item.wall];
      const [start, end] = item.alongMm.map(mm => mm / wallLength);
      svg.append(svgElement('line', {
        x1: ax + (bx-ax)*start, y1: ay + (by-ay)*start, x2: ax + (bx-ax)*end, y2: ay + (by-ay)*end,
        stroke: item.kind === 'door' ? '#f5f8f5' : '#6590ba', 'stroke-width': 6,
      }));
      label = [ax + (bx-ax)*(start+end)/2, ay + (by-ay)*(start+end)/2];
    }
    const [bx, by] = badgePosition(...label, badges);
    if (bx !== label[0] || by !== label[1]) svg.append(svgElement('line', {
      x1: label[0], y1: label[1], x2: bx, y2: by, stroke: '#59746a', 'stroke-width': 1,
    }));
    svg.append(svgElement('circle', {cx: bx, cy: by, r: 10, fill: '#fff', stroke: '#59746a'}));
    svg.append(svgElement('text', {
      x: bx, y: by, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#20312e',
      'font-size': 11, 'font-weight': 650, 'font-family': 'system-ui, sans-serif',
    }, String(i + 1)));
  });

  const area = points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i+1) % points.length];
    return sum + x*ny - nx*y;
  }, 0);
  points.forEach(([x, y], i) => {
    const [nx, ny] = points[(i+1) % points.length];
    const dx = nx-x, dy = ny-y;
    const offset = 37 * Math.sign(area) / Math.hypot(dx, dy);
    svg.append(svgElement('text', {
      x: (x+nx)/2 + dy*offset, y: (y+ny)/2 - dx*offset,
      'dominant-baseline': 'central', 'text-anchor': 'middle', 'font-size': 13,
      'font-family': 'system-ui, sans-serif', fill: '#20312e', stroke: '#f5f8f5',
      'stroke-width': 3, 'paint-order': 'stroke',
    }, `${format.format(plan.wallsMm[i])} mm`));
  });
  if (legend) active.forEach(({item, i}, row) => {
    const x = 16 + (row % columns)*width/columns;
    const y = planHeight + 12 + 19*Math.floor(row/columns);
    const maxName = Math.floor((width/columns - 40) / 7);
    const name = Array.from(item.name);
    const title = name.length > maxName ? name.slice(0, maxName - 1).join('') + '…' : item.name;
    svg.append(svgElement('text', {
      x, y, fill: '#20312e', 'font-family': 'system-ui, sans-serif', 'font-size': 12,
    }, `${i + 1}. ${title}`));
  });
  return svg;
}
