import {badgePosition} from './room-map.js';

export function meshPreview(canvas, onSelect, options = {}) {
  const context = canvas.getContext('2d');
  let vertices = [], faces = [], projected = [], ordered = [], points = [];
  let ground, colors, cull, labels;
  let unit = 1, yaw = 0, pitch = 0, zoom = 1, frame = 0, pointer;

  function repaint() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw() {
    frame = 0;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.scale(ratio, ratio);
    const scale = Math.min(width, height) * (options.fit ?? 0.83) * zoom / unit;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    projected = vertices.map(([x, y, z]) => {
      const tx = cy * x + sy * z, tz = cy * z - sy * x;
      return [width / 2 + tx * scale, height / 2 - (cp * y - sp * tz) * scale, sp * y + cp * tz];
    });
    if (ground) {
      context.beginPath();
      for (const index of ground) context.lineTo(projected[index][0], projected[index][1]);
      context.closePath();
      context.fillStyle = '#e8e1d5';
      context.fill();
      context.strokeStyle = '#9a978b';
      context.lineWidth = 1.5;
      context.stroke();
    }
    ordered = faces.map((indices, face) => ({indices, face, depth: indices.reduce((sum, i) => sum + projected[i][2], 0)}));
    if (cull) ordered = ordered.filter(({face}) => !cull[face] || -sy*cull[face][0] + cy*cull[face][1] <= 1e-6);
    ordered.sort((a, b) => a.depth - b.depth);
    for (const {indices: [i, j, k], face} of ordered) {
      const a = projected[i], b = projected[j], c = projected[k];
      const normal = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      const shade = Math.min(54, 10 * Math.log1p(Math.abs(normal)));
      const color = colors ? colors[face].map(channel => Math.min(255, channel + shade*.40 - 14)) : [35 + shade, 95 + shade, 91 + shade];
      context.fillStyle = `rgb(${color.join(',')})`;
      context.beginPath();
      context.moveTo(a[0], a[1]);
      context.lineTo(b[0], b[1]);
      context.lineTo(c[0], c[1]);
      context.closePath();
      context.fill();
    }
    const markers = labels ?? points.map((index, order) => ({index, text: String(order + 1)}));
    const badges = [];
    for (const {index, text, normal} of markers) {
      if (!projected[index] || (normal && -sy*normal[0] + cy*normal[1] > 1e-6)) continue;
      const [px, py] = projected[index];
      const [x, y] = labels ? badgePosition(px, py, badges) : [px, py];
      if (x !== px || y !== py) {
        context.beginPath();
        context.moveTo(px, py);
        context.lineTo(x, y);
        context.strokeStyle = '#526d61';
        context.lineWidth = 1;
        context.stroke();
      }
      context.fillStyle = '#ffd17c';
      context.beginPath();
      context.arc(x, y, 9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#173d37';
      context.font = 'bold 12px system-ui';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(text, x, y);
    }
  }

  function select(x, y) {
    const side = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    // Inspect frontmost painted triangles first. Never snap across the whole mesh.
    for (let i = ordered.length - 1; i >= 0; i--) {
      const indices = ordered[i].indices;
      const [a, b, c] = indices.map(index => projected[index]);
      const sides = [side(a, b), side(b, c), side(c, a)];
      if (Math.abs(sides[0] + sides[1] + sides[2]) < 0.01) continue;
      if (sides.some(v => v < 0) && sides.some(v => v > 0)) continue;
      const nearest = indices.map(index => ({
        index, distance: Math.hypot(projected[index][0] - x, projected[index][1] - y),
      })).sort((first, second) => first.distance - second.distance)[0];
      onSelect(nearest.distance <= 28 ? nearest.index : null);
      return;
    }
    onSelect(null);
  }

  function rotate(x, y) {
    yaw += x;
    pitch = Math.max(options.minPitch ?? -Math.PI / 2, Math.min(Math.PI / 2, pitch + y));
    repaint();
  }

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = {id: event.pointerId, x: event.clientX, y: event.clientY, moving: false};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    if (!pointer.moving && Math.hypot(dx, dy) < 5) return;
    rotate(dx / 125, dy / 125);
    Object.assign(pointer, {x: event.clientX, y: event.clientY, moving: true});
  });
  canvas.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    if (!pointer.moving && onSelect) {
      const rect = canvas.getBoundingClientRect();
      select(event.clientX - rect.left, event.clientY - rect.top);
    }
    pointer = null;
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });
  new ResizeObserver(repaint).observe(canvas);

  return {
    load(mesh, resetView = true) {
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (const vertex of mesh.vertices) vertex.forEach((value, i) => {
        min[i] = Math.min(min[i], value);
        max[i] = Math.max(max[i], value);
      });
      const centre = min.map((value, i) => (value + max[i]) / 2);
      unit = Math.hypot(...mesh.validation.dimensions);
      vertices = mesh.vertices.map(point => point.map((v, i) => v - centre[i]));
      faces = mesh.faces;
      ({ground, colors, cull, labels} = mesh);
      if (resetView) {
        yaw = options.yaw ?? 0;
        pitch = options.pitch ?? 0;
        zoom = 1;
      }
      repaint();
    },
    mark(indices) {
      points = indices;
      repaint();
    },
    rotate,
    zoom() {
      zoom = zoom === 1 ? 1.8 : 1;
      repaint();
      return zoom > 1;
    },
  };
}
