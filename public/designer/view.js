import { shelfColor } from './shelf-preview.js';
import { isStoragePantry } from './pantry.js';
import { cleanMm } from '../measurement.js';
import { getUnits, formatLength, lengthWithUnit } from '../units.js';
import { worldPoint, footprint } from './model.js';
const faces = [
  [0, 3, 2, 1],
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [3, 7, 6, 2],
  [0, 4, 7, 3],
  [1, 2, 6, 5],
];
const colors = [0.8, 1, 0.65, 1.08, 0.82, 0.9];
function tint(hex, f) {
  if (!/^#[a-f\d]{6}$/i.test(hex)) hex = '#bea27e';
  const rgb = [1, 3, 5].map((i) =>
    Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))),
  );
  return 'rgb(' + rgb.join(',') + ')';
}
function contains(points, x, y) {
  let v = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) v = !v;
  }
  return v;
}
function vertices(s, open, pantryDrawers) {
  const { x, y, z, w, h, d, motion } = s;
  const ps = [
    [x, y, z],
    [x + w, y, z],
    [x + w, y + h, z],
    [x, y + h, z],
    [x, y, z + d],
    [x + w, y, z + d],
    [x + w, y + h, z + d],
    [x, y + h, z + d],
  ];
  if (!motion || !open || (motion.pantryDrawer && !pantryDrawers)) return ps;
  if (motion.slide) return ps.map(([a, b, c]) => [a, b, c + open * (motion.travel ?? 230)]);
  const ang = open * Math.PI * ((motion.angle ?? 86.4) / 180) * motion.sign,
    cs = Math.cos(ang),
    sn = Math.sin(ang);
  return ps.map(([a, b, c]) => [
    motion.hinge + (a - motion.hinge) * cs - (c - motion.z) * sn,
    b,
    motion.z + (a - motion.hinge) * sn + (c - motion.z) * cs,
  ]);
}
// Smaller faces keep the painter order accurate where a tall door overlaps
// shallow racks and interior shelves at different heights.
function faceTiles(points, width, height) {
  const cols = Math.ceil(width / 75),
    rows = Math.ceil(height / 75);
  const [a, b, c, d] = points;
  const at = (u, v) =>
    a.map((value, i) => (1 - v) * (value + (b[i] - value) * u) + v * (d[i] + (c[i] - d[i]) * u));
  const tiles = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      tiles.push({
        ps: [
          at(x / cols, y / rows),
          at((x + 1) / cols, y / rows),
          at((x + 1) / cols, (y + 1) / rows),
          at(x / cols, (y + 1) / rows),
        ],
        edges: [y === 0, x === cols - 1, y === rows - 1, x === 0],
      });
    }
  return tiles;
}

function hue(material) {
  let hash = 0;
  for (const c of material ?? '') hash = (hash * 31 + c.charCodeAt(0)) | 0;
  return ['#9dba94', '#97b8c5', '#d2ab76', '#b6a0c1', '#cd9684', '#a5b8ad'][(hash >>> 0) % 6];
}
export function createView(canvas, data, options = {}) {
  const g = canvas.getContext('2d');
  const cam = Object.assign({ yaw: -0.55, pitch: 0.3, zoom: 1, dx: 0, dy: 0 }, options.camera);
  let hits = [],
    anchors = [],
    measurePoints = [],
    drag = null,
    observer,
    scaleNow = 1;
  function paint(scale = 1, out = canvas) {
    const c = out === canvas ? g : out.getContext('2d');
    const w = out === canvas ? Math.max(260, canvas.clientWidth) : out.width / scale,
      h = out === canvas ? Math.max(220, canvas.clientHeight) : out.height / scale;
    if (out === canvas) {
      scale = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
      }
    }
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, w, h);
    const bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#f3f1e9');
    bg.addColorStop(1, '#e7e8db');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    const modules = data.modules.filter((x) => !(options.hidden ?? []).includes(x.m.id));
    if (!modules.length && !options.room) {
      c.fillStyle = '#646b60';
      c.font = '16px system-ui';
      c.textAlign = 'center';
      c.fillText('Choose a design to start your drawing', w / 2, h / 2);
      return;
    }
    const footprints = modules.map(({ m }) => ({ ...footprint(m), m }));
    const roomOrigin = options.room ? [0] : [];
    const xmin = Math.min(...roomOrigin, ...footprints.map((p) => p.x)),
      xmax = Math.max(...(options.room ? [data.room.width] : []), ...footprints.map((p) => p.x + p.width));
    const zmin = Math.min(...roomOrigin, ...footprints.map((p) => p.z)),
      zmax = Math.max(...(options.room ? [data.room.depth] : []), ...footprints.map((p) => p.z + p.depth));
    const ymin = Math.min(0, ...modules.map(({ m }) => m.y)),
      ymax = Math.max(
        ...(options.room ? [data.room.height] : []),
        ...modules.map(({ m }) => m.y + m.height + m.topBox + (m.worktop === 'none' ? 0 : m.topThickness)),
      );
    const ctr = [(xmin + xmax) / 2, (ymin + ymax) / 2, (zmin + zmax) / 2];
    const cy = Math.cos(cam.yaw),
      sy = Math.sin(cam.yaw),
      cp = Math.cos(cam.pitch),
      sp = Math.sin(cam.pitch);
    const size =
      cam.zoom *
      Math.min(
        (w * 0.82) / (Math.abs(cy) * (xmax - xmin) + Math.abs(sy) * (zmax - zmin) + 120),
        (h * 0.78) /
          (Math.abs(cp) * (ymax - ymin) +
            Math.abs(sp) * (Math.abs(sy) * (xmax - xmin) + Math.abs(cy) * (zmax - zmin)) +
            120),
      );
    scaleNow = size;
    const project = ([x, y, z]) => {
      const a = x - ctr[0],
        b = y - ctr[1],
        d = z - ctr[2],
        sx = a * cy + d * sy,
        sz = -a * sy + d * cy;
      return [w / 2 + cam.dx + sx * size, h * 0.51 + cam.dy - (b * cp - sz * sp) * size, b * sp + sz * cp];
    };
    function line(points, color, width = 1) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    }
    // Floor grid is a spatial reference, centered on the assembly's footprint.
    if (!options.photo) {
      const span = Math.max(xmax - xmin, zmax - zmin, 1600) * 1.8,
        ax = Math.floor(ctr[0] / 250) * 250,
        az = Math.floor(ctr[2] / 250) * 250;
      for (let i = -Math.ceil(span / 250); i <= Math.ceil(span / 250); i++) {
        line(
          [
            [ax + i * 250, 0, az - span],
            [ax + i * 250, 0, az + span],
          ].map(project),
          '#d3d5c8',
          0.7,
        );
        line(
          [
            [ax - span, 0, az + i * 250],
            [ax + span, 0, az + i * 250],
          ].map(project),
          '#d3d5c8',
          0.7,
        );
      }
    }
    if (options.room) {
      const { width: rw, depth: rd, height: rh, features = [] } = data.room;
      const rect = (pts, color) => line([...pts, pts[0]].map(project), color, 1.2);
      rect(
        [
          [0, 0, 0],
          [rw, 0, 0],
          [rw, 0, rd],
          [0, 0, rd],
        ],
        '#788779',
      );
      rect(
        [
          [0, 0, 0],
          [rw, 0, 0],
          [rw, rh, 0],
          [0, rh, 0],
        ],
        '#abb5a9',
      );
      for (const f of features) {
        const wall = f.wall ?? 'back',
          p = (u, y) =>
            wall === 'back'
              ? [u, y, 0]
              : wall === 'front'
                ? [u, y, rd]
                : wall === 'left'
                  ? [0, y, u]
                  : [rw, y, u];
        rect(
          [
            p(f.at, f.sill),
            p(f.at + f.width, f.sill),
            p(f.at + f.width, f.sill + f.height),
            p(f.at, f.sill + f.height),
          ],
          '#829c9f',
        );
      }
    }
    for (const p of footprints) {
      const points = [
        [p.x, 0, p.z],
        [p.x + p.width, 0, p.z],
        [p.x + p.width, 0, p.z + p.depth],
        [p.x, 0, p.z + p.depth],
      ].map(project);
      c.fillStyle = 'rgba(57,59,45,.11)';
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y + 4) : c.moveTo(x, y + 4)));
      c.closePath();
      c.fill();
    }
    const polys = [];
    let dimensionShape;
    anchors = [];
    for (const { m, solids, panels } of modules)
      for (const s of solids) {
        if (options.hiddenLayers?.includes(s.kind) || options.hiddenParts?.includes(s.panelId)) continue;
        if (
          (options.section && ['front', 'back', 'rack'].includes(s.kind)) ||
          (options.section && s.kind === 'hardware' && s.motion)
        )
          continue;
        const panel = panels.find((p) => p.id === s.panelId);
        const verts = vertices(s, options.open ?? 0, options.pantryDrawers).map((p) => worldPoint(m, p)),
          uv = verts.map(project);
        let color = options.byBoard && panel ? hue(panel.material) : s.color;
        if (options.sag && panel?.sag !== undefined)
          color = panel.sag > panel.width / 200 ? '#cc7964' : '#7ca885';
        if (
          !s.decorative &&
          ((options.part && s.panelId === options.part) ||
            (options.component && s.componentId === options.component))
        )
          dimensionShape = { s, uv };
        for (let i = 0; i < faces.length; i++) {
          const ps = faces[i].map((k) => uv[k]),
            a = ps[0],
            b = ps[1],
            d = ps[2];
          if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) >= 0) continue;
          const grid = options.sag && i === 3 ? panel?.deflection?.grid : null;
          if (grid?.length > 1) {
            const interpolate = (x, z) => project(worldPoint(m, [s.x + x * s.w, s.y + s.h, s.z + z * s.d]));
            for (let z = 0; z < grid.length - 1; z++)
              for (let x = 0; x < grid[z].length - 1; x++) {
                const dx = 1 / (grid[z].length - 1),
                  dz = 1 / (grid.length - 1);
                const points = [
                  interpolate(x * dx, z * dz),
                  interpolate((x + 1) * dx, z * dz),
                  interpolate((x + 1) * dx, (z + 1) * dz),
                  interpolate(x * dx, (z + 1) * dz),
                ];
                const sag = (grid[z][x] + grid[z][x + 1] + grid[z + 1][x] + grid[z + 1][x + 1]) / 4;
                polys.push({
                  ps: points,
                  depth: points.reduce((a, p) => a + p[2], 0) / 4,
                  color: shelfColor(sag, panel.width / 200),
                  m,
                  s,
                  edges: [false, false, false, false],
                });
              }
            continue;
          }
          const colorOnFace = tint(color, colors[i]);
          const next = verts[faces[i][1]];
          const origin = verts[faces[i][0]],
            opposite = verts[faces[i][3]];
          const width = Math.hypot(...next.map((value, k) => value - origin[k]));
          const height = Math.hypot(...opposite.map((value, k) => value - origin[k]));
          const tiles =
            (isStoragePantry(m.type) || m.drawersBehindDoors) && (width > 150 || height > 150)
              ? faceTiles(ps, width, height)
              : [{ ps }];
          for (const tile of tiles)
            polys.push({
              ...tile,
              depth: tile.ps.reduce((n, p) => n + p[2], 0) / 4,
              color: colorOnFace,
              m,
              s,
            });
        }
        if (options.measure) for (let k = 0; k < 8; k++) anchors.push({ world: verts[k], point: uv[k] });
      }
    polys.sort((a, b) => a.depth - b.depth);
    hits = polys;
    for (const f of polys) {
      c.beginPath();
      f.ps.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fillStyle = f.color;
      c.fill();
      if (f.edges) {
        c.strokeStyle = f.color;
        c.lineWidth = 0.6;
        c.stroke();
        c.beginPath();
        for (const [i, edge] of f.edges.entries()) {
          if (!edge) continue;
          const a = f.ps[i],
            b = f.ps[(i + 1) % 4];
          c.moveTo(a[0], a[1]);
          c.lineTo(b[0], b[1]);
        }
      }
      c.strokeStyle = f.s.panelId && f.s.panelId === options.part ? '#087a58' : '#5c574345';
      c.lineWidth = f.s.panelId && f.s.panelId === options.part ? 2.5 : 0.7;
      c.stroke();
    }
    for (const p of footprints)
      if (options.dims || (options.selected === p.m.id && !options.photo)) {
        const a = project(worldPoint(p.m, [0, p.m.height + 95, 0])),
          b = project(worldPoint(p.m, [p.m.width, p.m.height + 95, 0]));
        if (options.dims) {
          line([a, b], '#507363');
          line(
            [
              [a[0], a[1] - 4],
              [a[0], a[1] + 4],
            ],
            '#507363',
          );
          line(
            [
              [b[0], b[1] - 4],
              [b[0], b[1] + 4],
            ],
            '#507363',
          );
        }
        c.textAlign = 'center';
        c.font = '600 12px system-ui';
        c.fillStyle = '#355c4b';
        c.fillText(
          options.dims ? lengthWithUnit(p.m.width) : p.m.name,
          (a[0] + b[0]) / 2,
          (a[1] + b[1]) / 2 - 8,
        );
      }
    if (dimensionShape && !options.photo) {
      const { uv, s } = dimensionShape;
      const labelAt = (from, to, offset, name, value) => {
        const a = uv[from],
          b = uv[to];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 22) return;
        const x = Math.min(w - 52, Math.max(52, (a[0] + b[0]) / 2 + offset[0]));
        const y = Math.min(h - 12, Math.max(14, (a[1] + b[1]) / 2 + offset[1]));
        line(
          [
            [a[0] + offset[0], a[1] + offset[1]],
            [b[0] + offset[0], b[1] + offset[1]],
          ],
          '#087454',
          1.5,
        );
        c.font = '600 11px system-ui';
        c.textAlign = 'center';
        const text = name + ' ' + lengthWithUnit(value),
          size = c.measureText(text).width + 10;
        c.fillStyle = '#fafbf3';
        c.fillRect(x - size / 2, y - 11, size, 17);
        c.fillStyle = '#215748';
        c.fillText(text, x, y + 1);
      };
      labelAt(4, 5, [0, 16], 'Width', s.w);
      labelAt(5, 6, [22, 0], 'Height', s.h);
      labelAt(1, 5, [0, -10], 'Depth', s.d);
    }
    for (const p of measurePoints) {
      const [x, y] = project(p);
      c.beginPath();
      c.arc(x, y, 4, 0, 2 * Math.PI);
      c.fillStyle = '#ac4b2d';
      c.fill();
    }
    if (measurePoints.length === 2) {
      const [a, b] = measurePoints.map(project);
      line([a, b], '#ac4b2d', 2);
      c.fillStyle = '#64301e';
      c.font = 'bold 13px system-ui';
      c.fillText(lengthWithUnit(distance()), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 5);
    }
  }
  const distance = () => Math.hypot(...measurePoints[0].map((v, i) => measurePoints[1][i] - v));
  function down(e) {
    if (e.button !== 0 && e.button !== 2) return;
    drag = { x: e.clientX, y: e.clientY, cam: { ...cam }, pan: e.shiftKey || e.button === 2, moved: false };
    if (options.move && e.button === 0 && !e.shiftKey) {
      const r = canvas.getBoundingClientRect(),
        hit = [...hits].reverse().find((f) => contains(f.ps, e.clientX - r.left, e.clientY - r.top));
      if (hit) {
        drag.module = hit.m;
        drag.start = [hit.m.x, hit.m.z];
      }
    }
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) < 3 && !drag.moved) return;
    drag.moved = true;
    if (drag.module) {
      const vx = dx / scaleNow,
        vz = dy / (scaleNow * Math.max(0.2, Math.abs(Math.sin(cam.pitch)))),
        cs = Math.cos(cam.yaw),
        sn = Math.sin(cam.yaw);
      const m = drag.module;
      const increment = getUnits() === 'in' ? 25.4 / 8 : 5;
      m.x = cleanMm(Math.round((drag.start[0] + vx * cs - vz * sn) / increment) * increment);
      m.z = cleanMm(Math.round((drag.start[1] + vx * sn + vz * cs) / increment) * increment);
      const f = footprint(m),
        xs = [0, data.room.width - f.width],
        zs = [0, data.room.depth - f.depth];
      for (const { m: v } of data.modules)
        if (v.id !== m.id) {
          const n = footprint(v);
          xs.push(n.x + n.width, n.x - f.width, n.x);
          zs.push(n.z + n.depth, n.z - f.depth, n.z);
        }
      const snap = (pos, vals) =>
        vals.filter((n) => Math.abs(n - pos) < 22).sort((a, b) => Math.abs(a - pos) - Math.abs(b - pos))[0] ??
        pos;
      m.x = snap(m.x, xs);
      m.z = snap(m.z, zs);
      options.onMeasure?.('X ' + formatLength(m.x) + ' / Z ' + lengthWithUnit(m.z));
    } else if (drag.pan) {
      cam.dx = drag.cam.dx + dx;
      cam.dy = drag.cam.dy + dy;
    } else {
      cam.yaw = drag.cam.yaw + dx * 0.008;
      cam.pitch = Math.max(-0.55, Math.min(1.48, drag.cam.pitch + dy * 0.007));
    }
    paint();
  }
  function up(e) {
    if (!drag) return;
    const clicked = !drag.moved,
      moved = drag.module;
    drag = null;
    if (!clicked) {
      if (moved) options.onMove?.(moved.id, moved.x, moved.z);
      return;
    }
    const r = canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    const hit = [...hits].reverse().find((f) => contains(f.ps, x, y));
    if (options.measure) {
      const a = anchors
        .filter((a) => Math.hypot(a.point[0] - x, a.point[1] - y) < 20)
        .sort(
          (a, b) => Math.hypot(a.point[0] - x, a.point[1] - y) - Math.hypot(b.point[0] - x, b.point[1] - y),
        )[0];
      if (a) {
        if (measurePoints.length === 2) measurePoints = [];
        measurePoints.push(a.world);
        paint();
        options.onMeasure?.(
          measurePoints.length === 2 ? lengthWithUnit(distance()) : 'Choose the second corner',
        );
      }
    } else if (hit) options.onPick?.(hit.m.id, hit.s.panelId, hit.s.componentId);
  }
  function wheel(e) {
    e.preventDefault();
    cam.zoom = Math.max(0.3, Math.min(6, cam.zoom * Math.exp(-e.deltaY * 0.0013)));
    paint();
  }
  const context = (e) => e.preventDefault(),
    cancel = () => {
      if (drag?.module) {
        [drag.module.x, drag.module.z] = drag.start;
        paint();
      }
      drag = null;
    };
  for (const [ev, fn] of [
    ['pointerdown', down],
    ['pointermove', move],
    ['pointerup', up],
    ['pointercancel', cancel],
    ['contextmenu', context],
  ])
    canvas.addEventListener(ev, fn);
  canvas.addEventListener('wheel', wheel, { passive: false });
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => paint());
    observer.observe(canvas);
  }
  paint();
  return {
    cam,
    paint,
    reset() {
      Object.assign(cam, { yaw: -0.55, pitch: 0.3, zoom: 1, dx: 0, dy: 0 });
      paint();
    },
    setData(next) {
      data = next;
      measurePoints = [];
      paint();
    },
    change(next) {
      Object.assign(options, next);
      if (!options.measure) measurePoints = [];
      paint();
    },
    image() {
      const out = document.createElement('canvas'),
        scale = 2800 / Math.max(1, canvas.clientWidth, canvas.clientHeight);
      out.width = Math.round(canvas.clientWidth * scale);
      out.height = Math.round(canvas.clientHeight * scale);
      paint(scale, out);
      paint();
      return out;
    },
    dispose() {
      observer?.disconnect();
      for (const [ev, fn] of [
        ['pointerdown', down],
        ['pointermove', move],
        ['pointerup', up],
        ['pointercancel', cancel],
        ['contextmenu', context],
        ['wheel', wheel],
      ])
        canvas.removeEventListener(ev, fn);
    },
  };
}
