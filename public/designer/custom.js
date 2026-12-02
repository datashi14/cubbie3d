export const panelPlanes = { xz: 'Horizontal shelf', zy: 'Vertical side', xy: 'Front or back' };

export function startingPanels(width, height, depth, thickness) {
  return [
    {
      id: 'top',
      name: 'Top',
      plane: 'xz',
      length: width,
      breadth: depth,
      x: 0,
      y: Math.max(0, height - thickness),
      z: 0,
    },
  ];
}

export function checkComponents(components) {
  if (!Array.isArray(components) || components.length > 150)
    throw Error('A custom piece supports up to 150 panels.');
  const ids = new Set();
  const finite = (v, low, high) => typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high;
  for (const c of components) {
    if (!c || typeof c.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(c.id) || ids.has(c.id))
      throw Error('Each custom panel needs a unique ID.');
    ids.add(c.id);
    if (
      !Object.hasOwn(panelPlanes, c.plane) ||
      typeof c.name !== 'string' ||
      !c.name.trim() ||
      c.name.length > 128 ||
      ![c.length, c.breadth].every((v) => finite(v, 1, 12000)) ||
      ![c.x, c.y, c.z].every((v) => finite(v, -12000, 12000)) ||
      (c.thickness != null && !finite(c.thickness, 1, 150)) ||
      (c.material != null && (typeof c.material !== 'string' || c.material.length > 128))
    )
      throw Error('Check the custom panel name, plane, dimensions and position.');
  }
}

export function buildCustom(m, board, warn) {
  try {
    checkComponents(m.components);
  } catch (e) {
    warn(e.message);
    return;
  }
  if (!m.components.length) warn('Add a panel to this custom piece.');
  for (const c of m.components) {
    const t = c.thickness ?? m.thickness;
    const [w, h, d] =
      c.plane === 'xz'
        ? [c.length, t, c.breadth]
        : c.plane === 'zy'
          ? [t, c.breadth, c.length]
          : [c.length, c.breadth, t];
    const panel = board('component-' + c.id, c.name, c.plane, c.x, c.y, c.z, w, h, d, {
      material: c.material || m.material,
    });
    if (!panel) continue;
    const dims =
      c.plane === 'xy'
        ? [panel.width, panel.height, t]
        : c.plane === 'zy'
          ? [t, panel.height, panel.width]
          : [panel.width, t, panel.height];
    if (
      Math.min(c.x, c.y, c.z) < 0 ||
      [c.x + dims[0] - m.width, c.y + dims[1] - m.height, c.z + dims[2] - m.depth].some((v) => v > 1e-6)
    )
      warn(c.name + ' extends beyond the piece dimensions.');
  }
}
