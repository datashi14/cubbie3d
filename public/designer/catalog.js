import { defaultRoom, footprint, makeModule, presets, uid } from './model.js';

export const assemblyTypes = {
  cornerBase: 'L-shaped corner base',
  lKitchen: 'L-shaped kitchen',
  walkInL: 'L-shaped walk-in closet',
  walkInU: 'U-shaped walk-in closet',
  diningSet: 'Dining table & four chairs',
};

export const catalogGroups = {
  Kitchen: [
    'base',
    'doubleBase',
    'drawers',
    'wall',
    'openUpper',
    'blindBase',
    'assembly:cornerBase',
    'assembly:lKitchen',
    'island',
    'sink',
    'oven',
    'dishwasher',
    'hood',
    'fridge',
    'larder',
    'drawerPantry',
    'larderStorage',
    'pullout',
  ],
  'Closets & storage': [
    'bookcase',
    'wardrobe',
    'closetTower',
    'closetShelves',
    'assembly:walkInL',
    'assembly:walkInU',
    'chest',
    'hall',
    'tv',
  ],
  Furniture: ['diningTable', 'diningChair', 'coffeeTable', 'bench', 'assembly:diningSet'],
  'My designs': ['custom'],
};

export const featuredItems = [
  'base',
  'wall',
  'assembly:lKitchen',
  'bookcase',
  'assembly:walkInU',
  'assembly:diningSet',
];

export function studioModule(type, roomSettings = {}) {
  const room = { ...defaultRoom(), ...roomSettings };
  const m = makeModule(type);
  if (['wall', 'openUpper', 'hood'].includes(type)) {
    m.y = room.wallHeight;
    m.height = Math.max(150, room.upperHeight - room.wallHeight);
  }
  if (type === 'larderStorage') m.x = 150;
  if (m.worktop !== 'none') m.height = room.workHeight - m.topThickness;
  return m;
}

// All assembly members are ordinary editable project modules. X/Z are offsets
// from the rear-left of the bounding box. Angles orient each face into the aisle.
function layouts(key) {
  const corner = [
    ['blindBase', 0, 0, 0],
    ['drawers', 0, 580, 270],
  ];
  const closet = [
    ['closetTower', 550, 0, 0],
    ['closetShelves', 1350, 0, 0],
    ['closetShelves', 0, 550, 270],
    ['closetTower', 0, 1150, 270],
  ];
  switch (key) {
    case 'cornerBase':
      return corner;
    case 'lKitchen':
      return [
        ...corner,
        ['sink', 1100, 0, 0],
        ['doubleBase', 1900, 0, 0],
        ['base', 0, 1180, 270],
        ['wall', 1100, 0, 0],
        ['openUpper', 1900, 0, 0],
        ['openUpper', 0, 580, 270],
      ];
    case 'walkInL':
      return closet;
    case 'walkInU':
      return [...closet, ['closetTower', 1950, 550, 90], ['closetShelves', 1950, 1350, 90]];
    case 'diningSet':
      return [
        ['diningTable', 0, 510, 0],
        ['diningChair', 170, 0, 0],
        ['diningChair', 880, 0, 0],
        ['diningChair', 170, 1390, 180],
        ['diningChair', 880, 1390, 180],
      ];
    default:
      throw new Error('Unknown assembly.');
  }
}

function translateTo(modules, x, z) {
  if (!modules.length) return modules;
  const minX = Math.min(...modules.map((m) => m.x));
  const minZ = Math.min(...modules.map((m) => m.z));
  return modules.map((m) => ({
    ...m,
    x: Number(x) + (Number(m.x) - minX),
    z: Number(z) + (Number(m.z) - minZ),
  }));
}

export function instantiateAssembly(key, { x = 0, z = 0, room, templates = [] } = {}) {
  if (key.startsWith('custom:')) {
    const saved = templates.find((t) => t.id === key.slice(7));
    if (!saved?.modules?.length) throw new Error('Saved arrangement is unavailable.');
    return translateTo(
      saved.modules.map((m) => makeModule(m.type, { ...structuredClone(m), id: uid() })),
      x,
      z,
    );
  }
  return translateTo(
    layouts(key).map(([type, left, rear, angle]) => ({
      ...studioModule(type, room),
      x: left,
      z: rear,
      angle,
    })),
    x,
    z,
  );
}

export function catalogName(key, savedModules = [], savedAssemblies = []) {
  if (key.startsWith('assembly:custom:')) return savedAssemblies.find((t) => t.id === key.slice(16))?.name;
  if (key.startsWith('assembly:')) return assemblyTypes[key.slice(9)];
  if (key.startsWith('custom:')) return savedModules.find((t) => t.id === key.slice(7))?.name;
  return presets[key]?.[0];
}

export function modulesForItem(key, { room, savedModules = [], savedAssemblies = [] } = {}) {
  if (key.startsWith('assembly:'))
    return instantiateAssembly(key.slice(9), { room, templates: savedAssemblies });
  if (key.startsWith('custom:')) {
    const m = savedModules.find((t) => t.id === key.slice(7))?.module;
    if (!m) throw new Error('Saved design is unavailable.');
    return [makeModule(m.type, { ...structuredClone(m), id: uid(), x: 0, z: 0 })];
  }
  if (!Object.hasOwn(presets, key)) throw new Error('Unknown design.');
  return [studioModule(key, room)];
}

export function placeInRoom(modules, existing, room) {
  const envelope = (m) => ({ ...footprint(m), y: Number(m.y), height: Number(m.height) });
  const obstacles = existing.map((v) => makeModule(v.type, v)).map(envelope);
  const padding = modules.some((m) => m.type === 'larderStorage') ? 150 : 0;
  const baseX = Math.min(...modules.map((m) => m.x));
  const boxes = modules
    .map(envelope)
    .map((b) => ({ ...b, x: b.x - baseX - padding, width: b.width + 2 * padding }));
  const xs = [...new Set([0, ...obstacles.map((b) => b.x + b.width)])]
    .map((x) => x + padding)
    .sort((a, b) => a - b);
  const zs = [...new Set([0, ...obstacles.map((b) => b.z + b.depth)])].sort((a, b) => a - b);
  // Prefer the rear wall and allow uppers to stack above floor cabinets.
  for (const z of zs)
    for (const x of xs) {
      const fits = boxes.every((b) => {
        const left = b.x + x,
          rear = b.z + z;
        return (
          left >= 0 &&
          rear >= 0 &&
          left + b.width <= room.width &&
          rear + b.depth <= room.depth &&
          obstacles.every(
            (o) =>
              b.y >= o.y + o.height ||
              o.y >= b.y + b.height ||
              left >= o.x + o.width ||
              o.x >= left + b.width ||
              rear >= o.z + o.depth ||
              o.z >= rear + b.depth,
          )
        );
      });
      if (fits) return translateTo(modules, x, z);
    }
  return translateTo(modules, xs.at(-1), 0);
}
