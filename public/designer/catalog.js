import { isStoragePantry } from './pantry.js';
import { defaultRoom, footprint, makeModule, presets, uid } from './model.js';

export const assemblyTypes = {
  cornerBase: 'L-shaped corner base',
  lKitchen: 'L-shaped kitchen',
  walkInL: 'L-shaped walk-in closet',
  walkInU: 'U-shaped walk-in closet',
  diningSet: 'Dining table & four chairs',
};

export const roomTemplates = {
  kitchen: {
    label: 'Kitchen room',
    width: 4200,
    depth: 3300,
    layout: 'lKitchen',
    features: [
      ['Window', 'back', 2790, 1200, 900, 1050],
      ['Door', 'front', 3000, 860, 2050, 0],
    ],
  },
  closet: {
    label: 'Walk-in closet room',
    width: 2600,
    depth: 2600,
    layout: 'walkInU',
    features: [['Door', 'front', 870, 860, 2050, 0]],
  },
  bedroom: {
    label: 'Bedroom',
    width: 4200,
    depth: 3700,
    features: [
      ['Window', 'right', 850, 1400, 1100, 900],
      ['Door', 'front', 250, 860, 2050, 0],
    ],
  },
  lounge: {
    label: 'Lounge room',
    width: 4800,
    depth: 4100,
    features: [
      ['Window', 'left', 750, 1700, 1100, 850],
      ['Door', 'front', 3700, 860, 2050, 0],
    ],
  },
};

export function createRoomLayout(key, dimensions = {}) {
  if (!Object.hasOwn(roomTemplates, key)) throw Error('Choose a room layout.');
  const template = roomTemplates[key];
  const room = { ...defaultRoom(), width: template.width, depth: template.depth, ...dimensions };
  room.upperHeight = Math.min(room.upperHeight, room.height);
  room.wallHeight = Math.min(room.wallHeight, room.upperHeight - 150);
  room.showEnvelope = true;
  room.features = template.features.flatMap(([kind, wall, at, width, height, sill]) => {
    const wallLength = ['back', 'front'].includes(wall) ? room.width : room.depth;
    if (width > wallLength || sill + height > room.height) return [];
    return [{ id: uid(), kind, wall, at: Math.min(at, wallLength - width), width, height, sill, depth: 0 }];
  });
  const right = room.width,
    front = room.depth;
  const furniture =
    key === 'bedroom'
      ? [
          ['bedReference', (right - 1600) / 2, 60, 0],
          ['chest', right - 850, 220, 0],
          ['wardrobe', 0, front - 1400, 270],
        ]
      : [
          ['sofaReference', (right - 2250) / 2, front - 1020, 180],
          ['coffeeTable', (right - 1000) / 2, front - 2000, 0],
          ['tv', (right - 1400) / 2, 30, 0],
          ['armchairReference', room.width - 960, front - 2260, 90],
          ['bookcase', 120, 0, 0],
        ];
  const modules = template.layout
    ? instantiateAssembly(template.layout, { room })
    : furniture.map(([type, x, z, angle]) =>
        makeModule(type, {
          x: Math.max(x, 0),
          z: Math.max(z, 0),
          angle,
          y: 0,
          ...(['tv', 'wardrobe'].includes(type) ? { sections: 2 } : {}),
        }),
      );
  return { room, modules };
}

export const catalogGroups = {
  Kitchen: [
    'base',
    'openPulloutBase',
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
    'splitPantry',
    'trayPantry',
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
  'Room furniture': ['bedReference', 'sofaReference', 'armchairReference'],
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
  if (isStoragePantry(type) || type === 'openPulloutBase') m.x = 150;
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
  const padding = modules.some((m) => isStoragePantry(m.type) || m.type === 'openPulloutBase') ? 150 : 0;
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
