export const itemColors = {
  cabinet: [184, 133, 81], countertop: [124, 139, 148], appliance: [92, 109, 123],
  table: [175, 126, 83], chair: [186, 144, 103], sofa: [91, 136, 132],
  bed: [117, 126, 167], storage: [171, 148, 112], other: [142, 152, 155],
};

export function badgePosition(x, y, occupied) {
  for (const [dx, dy] of [[0, 0], [-23, 0], [23, 0], [0, -23], [0, 23], [-23, -23], [23, -23], [-46, 0], [46, 0]]) {
    const next = [x + dx, y + dy];
    if (occupied.every(([px, py]) => Math.hypot(px - next[0], py - next[1]) >= 22)) {
      occupied.push(next);
      return next;
    }
  }
  return [x, y];
}

export function roomMapMesh(plan, map) {
  const vertices = [], faces = [], colors = [], cull = [], labels = [];
  const point = (x, y, z) => vertices.push([x, y, z]) - 1;
  const ground = plan.outline.map(([x, z]) => point(x, 0, z));

  function quad(indices, color, normal = null) {
    const [a, b, c, d] = indices;
    faces.push([a, b, c], [a, c, d]);
    colors.push(color, color);
    cull.push(normal, normal);
  }

  function box(x, y, z, width, height, depth, color) {
    const a = point(x, y, z), b = point(x + width, y, z);
    const c = point(x + width, y, z + depth), d = point(x, y, z + depth);
    const e = point(x, y + height, z), f = point(x + width, y + height, z);
    const g = point(x + width, y + height, z + depth), h = point(x, y + height, z + depth);
    quad([e, f, g, h], color.map(channel => channel + 12));
    quad([a, b, f, e], color);
    quad([b, c, g, f], color.map(channel => channel - 12));
    quad([c, d, h, g], color);
    quad([d, a, e, h], color.map(channel => channel - 12));
  }

  const outline = plan.outline;
  const direction = Math.sign(outline.reduce((sum, [x, z], i) => {
    const [nx, nz] = outline[(i + 1) % outline.length];
    return sum + x*nz - nx*z;
  }, 0));
  const items = map.items.filter(item => !item.error);
  const wallColor = [183, 201, 194];
  outline.forEach(([x, z], i) => {
    const [endX, endZ] = outline[(i + 1) % outline.length];
    const length = plan.wallsMm[i];
    const dx = (endX - x) / length, dz = (endZ - z) / length;
    const normal = [dz * direction, -dx * direction];
    const openings = items.filter(item => item.wall === i);
    for (const item of openings) {
      const offset = (item.alongMm[0] + item.alongMm[1])/2;
      labels.push({index: point(x + offset*dx, item.bottomMm + item.heightMm/2, z + offset*dz),
        text: String(map.items.indexOf(item) + 1), normal});
    }
    const cuts = [...new Set([0, length, ...openings.flatMap(item => item.alongMm)])].sort((a, b) => a - b);
    function panel(from, to, bottom, top) {
      if (top - bottom < 1) return;
      const at = (offset, y) => point(x + offset*dx, y, z + offset*dz);
      quad([at(from, bottom), at(to, bottom), at(to, top), at(from, top)], wallColor, normal);
    }
    for (let j = 1; j < cuts.length; j++) {
      const from = cuts[j - 1], to = cuts[j];
      const active = openings.filter(({alongMm: [a, b]}) => a <= from && b >= to)
        .sort((a, b) => a.bottomMm - b.bottomMm);
      let bottom = 0;
      for (const item of active) {
        panel(from, to, bottom, item.bottomMm);
        bottom = Math.max(bottom, item.bottomMm + item.heightMm);
      }
      panel(from, to, bottom, map.heightMm);
    }
  });

  map.items.forEach((item, i) => {
    if (!item.originMm || item.error) return;
    const [x, y, z] = item.originMm;
    const {widthMm: w, heightMm: h, depthMm: d} = item;
    const color = itemColors[item.kind] ?? itemColors.other;
    if (item.kind === 'table') {
      box(x, y + h*.90, z, w, h*.10, d, color);
      for (const x0 of [x + w*.06, x + w*.81]) {
        for (const z0 of [z + d*.06, z + d*.81]) box(x0, y, z0, w*.13, h*.90, d*.13, color);
      }
    } else if (item.kind === 'sofa' || item.kind === 'chair') {
      box(x, y, z, w, h*.52, d, color);
      box(x, y + h*.52, z, w, h*.48, d*.20, color);
      for (const x0 of [x, x + w*.90]) box(x0, y + h*.52, z + d*.20, w*.10, h*.20, d*.80, color);
    } else {
      box(x, y, z, w, h, d, color);
    }
    labels.push({index: point(x + w/2, y + h, z + d/2), text: String(i + 1)});
  });

  return {
    vertices, faces, ground, colors, cull, labels,
    validation: {dimensions: [0, 1, 2].map(axis => {
      const values = vertices.map(p => p[axis]);
      return Math.max(...values) - Math.min(...values);
    })},
  };
}
