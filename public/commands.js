import { isStoragePantry, pantryLayouts } from './designer/pantry.js';
import { alignModes, alignmentChanges } from './designer/arrange.js';
import { instantiateAssembly, assemblyTypes, placeInRoom } from './designer/catalog.js';
import { checkComponents } from './designer/custom.js';
import { materialLibrary, applyMaterialToModule, applyMaterialToSheet } from './materials-model.js';
import {
  makeModule,
  presets,
  defaultRoom,
  buildModule,
  buildProject,
  footprint,
} from './designer/model.js';
import { editCutRow, reviewCutList } from './cut-list.js';
import { defaultSettings, optimize } from './optimizer.js';
import { uid } from './ui.js';
import { projectReport } from './command-reports.js';
import { drawerKits } from './designer/drawer-kits.js';
import { fixedAmounts, quoteCurrency, requireUsd, unknownCurrency } from './ops-currency.js';
const string = (limit = 128) => ({ type: 'string', minLength: 1, maxLength: limit });
const number = (min, max, integer = false) => ({
  type: integer ? 'integer' : 'number',
  minimum: min,
  maximum: max,
});
const enumeration = (...values) => ({ type: 'string', enum: values });
const flag = { type: 'boolean' },
  dim = number(1, 12000),
  count = number(0, 32, true);
const edges = { type: 'array', items: flag, minItems: 4, maxItems: 4 };
const angle = { type: 'integer', enum: [0, 90, 180, 270] };
const coord = number(-50000, 50000);
const position = { x: coord, y: number(0, 12000), z: coord, angle };
const shade = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', maxLength: 7 };
const optionalText = (maxLength) => ({ type: 'string', minLength: 0, maxLength });
const language = enumeration('en', 'de', 'es', 'pl', 'pt', 'ru');
const moduleFields = {
  seatHeight: dim,
  apronHeight: dim,
  legInset: number(0, 600),
  blindWidth: dim,
  pantryDrawerZone: number(200, 2000),
  pantryLayout: enumeration(...Object.keys(pantryLayouts)),
  pantryRackCount: number(0, 8, true),
  pantryRackDepth: number(25, 160),
  pantryFrontStyle: enumeration('shaker', 'slab'),
  doorStyle: enumeration('shaker', 'slab'),
  doorBorder: number(12, 150),
  doorRecess: number(1, 20),
  drawersBehindDoors: flag,
  doorsDeferred: flag,
  drawerDivider: flag,
  name: string(),
  width: dim,
  height: dim,
  depth: dim,
  ...position,
  doors: count,
  shelves: count,
  drawers: count,
  sections: number(1, 16, true),
  material: string(),
  frontMaterial: string(),
  backMaterial: string(),
  drawerMaterial: string(),
  thickness: number(6, 100),
  backThickness: number(1, 36),
  backset: number(6, 90),
  legHeight: number(0, 400),
  gap: number(0, 20),
  hand: enumeration('left', 'right'),
  handle: enumeration('bar', 'knob', 'cup', 'edgePull', 'push', 'gola', 'none'),
  pullOrientation: enumeration('auto', 'horizontal', 'vertical'),
  pullHeight: number(5, 95, true),
  pullInset: number(8, 250),
  edgePullPosition: enumeration('top', 'bottom'),
  golaPosition: enumeration('top', 'bottom'),
  inset: flag,
  rail: flag,
  innerDrawer: flag,
  pullout: flag,
  light: flag,
  adjustable: flag,
  plinth: flag,
  back: enumeration('overlay', 'groove', 'none'),
  worktop: enumeration('laminate', 'stone', 'none'),
  joint: enumeration('screw', 'cam'),
  color: shade,
  frontColor: shade,
  paintRAL: optionalText(12),
  sheen: enumeration('Matt', 'Satin', 'Gloss'),
  pullSpacing: number(16, 600),
  hinge: enumeration('Concealed 35 mm', 'Blum CLIP top', 'Emuca cup hinge'),
  runner: enumeration('Side mount', 'Undermount', 'Push to open', ...Object.keys(drawerKits)),
  load: number(0, 500),
  modulus: number(500, 25000),
  creep: { type: 'number', enum: [1, 1.5, 2, 3.25] },
  lamination: { type: 'number', enum: [1, 2, 5.5] },
  rearSupport: flag,
  centreSupport: flag,
  topBox: number(0, 1500),
  legMode: enumeration('auto', 'four'),
  pelmet: number(0, 250),
  endLeft: flag,
  endRight: flag,
  fillLeft: number(0, 500),
  fillRight: number(0, 500),
  topThickness: number(8, 120),
  overhang: number(0, 600),
  splash: number(0, 1800),
  appliance: enumeration('None', 'Sink', 'Hob', 'Oven', 'Dishwasher', 'Hood', 'Refrigerator'),
};
const panelFields = {
  material: string(),
  band: optionalText(128),
  rotate: flag,
  edges,
  grain: enumeration('width', 'height'),
  widthOffset: number(-12000, 2000),
  heightOffset: number(-12000, 2000),
  paintRAL: optionalText(12),
  sheen: moduleFields.sheen,
};
const partFields = {
  name: string(),
  width: number(1, 100000),
  height: number(1, 100000),
  qty: number(1, 500, true),
  rotate: flag,
  material: string(),
  edges,
  band: optionalText(128),
};
const runFields = {
  continuousRuns: flag,
  worktopBlank: number(100, 12000),
  stoneBlank: number(100, 12000),
  plinthBlank: number(100, 12000),
  pelmetBlank: number(100, 12000),
};
const featureFields = {
  kind: enumeration('Door', 'Window', 'Niche', 'Column'),
  wall: enumeration('back', 'front', 'left', 'right'),
  at: number(0, 12000),
  sill: number(0, 12000),
  width: dim,
  height: dim,
  depth: dim,
};
const obj = (properties, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const def = (description, properties, required) => ({ description, parameters: obj(properties, required) });
const componentFields = {
  name: string(),
  plane: enumeration('xz', 'zy', 'xy'),
  length: dim,
  breadth: dim,
  thickness: number(1, 150),
  material: optionalText(128),
  x: number(-12000, 12000),
  y: number(-12000, 12000),
  z: number(-12000, 12000),
};
export const commands = {
  align_items: def(
    'Align selected items in room coordinates relative to a fixed reference piece. Use existing module IDs.',
    {
      reference: string(),
      items: { type: 'array', items: string(), minItems: 1, maxItems: 149 },
      mode: enumeration(...Object.keys(alignModes)),
    },
    ['reference', 'items', 'mode'],
  ),
  add_assembly: def(
    'Insert an editable arrangement. Use a built-in key (' +
      Object.keys(assemblyTypes).join(', ') +
      ') or a saved arrangement id prefixed with custom:. Omit coordinates for free-space placement.',
    { layout: string(), x: coord, z: coord },
    ['layout'],
  ),
  add_component: def(
    'Add a rectangular panel to a custom furniture piece. Face and position dimensions are mm. Thickness and material default to the piece.',
    { id: string(), ...componentFields },
    ['id', 'name', 'plane', 'length', 'breadth'],
  ),
  edit_component: def(
    'Change a custom panel by component ID.',
    { id: string(), component: string(), ...componentFields },
    ['id', 'component'],
  ),
  remove_component: def(
    'Remove a panel from a custom furniture piece.',
    { id: string(), component: string() },
    ['id', 'component'],
  ),
  apply_material: def(
    'Apply a material-library recipe including its actual thickness to a cabinet, its back, or the default sheet.',
    { recipe: string(), target: enumeration('sheet', 'case', 'back'), id: string() },
    ['recipe', 'target'],
  ),
  add_cabinet: def(
    'Add a cabinet preset. Omitted dimensions use the preset. Position defaults to the end of the run.',
    { type: enumeration(...Object.keys(presets)), ...moduleFields },
    ['type'],
  ),
  edit_cabinet: def(
    'Edit dimensions, position, finish, hardware choices or interior of a specified cabinet.',
    { id: string(), ...moduleFields },
    ['id'],
  ),
  remove_cabinet: def('Remove one specific cabinet from the design.', { id: string() }, ['id']),
  move_cabinet: def(
    'Position one cabinet at absolute millimetre coordinates and/or rotate by a quarter turn. For the newest cabinet use $last.',
    { id: string(), ...position },
    ['id'],
  ),
  copy_cabinet: def(
    'Duplicate a cabinet with all interiors and panel settings. Defaults to the end of the run.',
    { id: string(), name: string(), ...position },
    ['id'],
  ),
  edit_column: def(
    'Set shelves, drawers or a hanging rail for one numbered interior column (1-based).',
    {
      id: string(),
      column: number(1, 16, true),
      shelves: number(0, 30, true),
      drawers: number(0, 20, true),
      rail: flag,
    },
    ['id', 'column'],
  ),
  edit_panel: def(
    'Override one generated panel by cabinet id and panel key. Offset values are absolute millimetre offsets from its generated size.',
    { id: string(), panel: string(), ...panelFields },
    ['id', 'panel'],
  ),
  replace_material: def(
    'Replace an exact board material name throughout cabinet design slots, panels and matching cut-list rows.',
    { from: string(), to: string() },
    ['from', 'to'],
  ),
  fit_niche: def(
    'Fit a cabinet to an opening using widths at floor and ceiling and heights at left and right. All values in mm.',
    { id: string(), wf: dim, wc: dim, hl: dim, hr: dim, scribe: number(0, 200) },
    ['id', 'wf', 'wc', 'hl', 'hr', 'scribe'],
  ),
  set_worktop_cutout: def(
    'Set the rectangular sink or hob opening relative to the left and back of its worktop in mm.',
    { id: string(), x: number(0, 12000), z: number(0, 12000), width: dim, depth: dim },
    ['id', 'x', 'z', 'width', 'depth'],
  ),
  save_cabinet_preset: def(
    'Save a copy of one cabinet in this project under a unique preset name.',
    { id: string(), name: string() },
    ['id', 'name'],
  ),
  add_from_preset: def(
    'Insert a named project preset. The browser also accepts workshop presets available in this workspace.',
    { preset: string(), ...moduleFields },
    ['preset'],
  ),
  add_part: def('Add a manual rectangular panel to the cutting plan, in millimetres.', partFields, [
    'name',
    'width',
    'height',
  ]),
  edit_part: def(
    'Change one cut-list row, including quantity, rotation and edge banding.',
    { id: string(), ...partFields },
    ['id'],
  ),
  remove_part: def('Remove an entire cut-list row.', { id: string() }, ['id']),
  set_sheet: def(
    'Configure the sheet and guillotine optimizer. useStock limits available supply to warehouse stock.',
    {
      material: string(),
      width: number(1, 100000),
      height: number(1, 100000),
      margin: number(0, 1000),
      kerf: number(0, 100),
      strategy: enumeration('optimal', 'square', 'long'),
      useStock: flag,
      reuseOffcuts: flag,
      band: optionalText(128),
    },
  ),
  set_room: def('Set room dimensions and reference heights in millimetres.', {
    width: dim,
    depth: dim,
    height: dim,
    workHeight: dim,
    wallHeight: dim,
    upperHeight: dim,
    ...runFields,
    alignCabinets: flag,
  }),
  add_room_feature: def('Place a door, window, niche or column along a wall.', featureFields, [
    'kind',
    'wall',
    'at',
    'width',
    'height',
  ]),
  edit_room_feature: def(
    'Adjust one existing room opening, column or niche.',
    { id: string(), ...featureFields },
    ['id'],
  ),
  remove_room_feature: def('Remove an existing room opening, column or niche.', { id: string() }, ['id']),
  generate_report: def(
    'Generate a read-only report or workshop document for download. Reports use the result of preceding edits. Optionally scope to a cabinet by id. Router exports require a notched panel id or a cabinet id and panel key.',
    {
      kind: enumeration(
        'bill_of_materials',
        'construction_checks',
        'cut_plan',
        'edge_stock',
        'estimate',
        'shopping_list',
        'drilling_cards',
        'stone_order',
        'elevation',
        'router_svg',
        'router_dxf',
      ),
      id: string(),
      panel: string(),
      angle,
      language,
      note: optionalText(160),
      stripDepth: number(40, 1000),
    },
    ['kind'],
  ),
  rename_project: def('Rename the current project.', { name: string() }, ['name']),
  set_proposal: def('Edit a customer proposal option. Fixed discounts are in US dollars (USD).', {
    client: string(),
    name: string(),
    markup: number(0, 1000),
    labor: number(0, 1000),
    discount: number(0, 100000),
    tax: number(0, 100),
    option: number(1, 4, true),
    display: enumeration('detail', 'module', 'summary', 'trade'),
    purchasing: enumeration('area', 'stock'),
    discountType: enumeration('fixed', 'percent'),
    memo: optionalText(3000),
  }),
  generate_cut_list: def(
    'Regenerate design-derived cut rows, preserving independently entered manual parts.',
    {},
  ),
};
function validate(value, rule, path) {
  if (rule.enum && !rule.enum.includes(value)) throw Error(path + ' must be one of ' + rule.enum.join(', '));
  if (rule.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error(path + ' must be an object');
    for (const k of rule.required) if (!Object.hasOwn(value, k)) throw Error(path + ' needs ' + k);
    for (const [k, v] of Object.entries(value)) {
      if (!Object.hasOwn(rule.properties, k)) throw Error('Unknown field ' + k);
      validate(v, rule.properties[k], k);
    }
    return;
  }
  if (rule.type === 'array') {
    if (!Array.isArray(value) || value.length < rule.minItems || value.length > rule.maxItems)
      throw Error(path + ' has an invalid number of items');
    value.forEach((v) => validate(v, rule.items, path));
    return;
  }
  if (['integer', 'number'].includes(rule.type)) {
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < rule.minimum ||
      value > rule.maximum ||
      (rule.type === 'integer' && !Number.isInteger(value))
    )
      throw Error(path + ' is outside the allowed range');
    return;
  }
  if (
    typeof value !== rule.type ||
    (rule.type === 'string' &&
      (value.trim().length < (rule.minLength ?? 1) ||
        value.length > (rule.maxLength ?? 128) ||
        (rule.pattern && !new RegExp(rule.pattern).test(value))))
  )
    throw Error('Invalid ' + path);
}
function byId(list, id) {
  const i = list.findIndex((row) => row.id === id);
  if (i < 0) throw Error('Unknown project item ' + id);
  return i;
}
export function regenerate(p) {
  p.parts = reviewCutList(p, buildProject(p)).rows;
}
export function applyCommands(project, actions, workspace = {}) {
  return executeCommands(project, actions, workspace).project;
}
export function executeCommands(project, actions, workspace = {}) {
  if (!Array.isArray(actions) || actions.length < 1 || actions.length > 60)
    throw Error('A proposal needs 1–60 tool actions.');
  const p = structuredClone(project);
  p.parts ??= [];
  p.modules ??= [];
  p.settings = { ...defaultSettings, ...p.settings };
  p.room = { ...defaultRoom(), ...p.room };
  const reports = [];
  const getCabinet = (id) => p.modules[byId(p.modules, id === '$last' ? p.modules.at(-1)?.id : id)];
  const nextX = () =>
    p.modules.reduce((end, m) => Math.max(end, (m.x || 0) + footprint(makeModule(m.type, m)).width), 0);
  for (const action of actions) {
    if (!action || !Object.hasOwn(commands, action.tool)) throw Error('Unsupported tool');
    const a = action.args;
    validate(a, commands[action.tool].parameters, action.tool);
    const { id, ...changes } = a;
    switch (action.tool) {
      case 'align_items':
        for (const move of alignmentChanges(p.modules, a.reference, a.items, a.mode)) {
          Object.assign(getCabinet(move.id), { x: move.x, z: move.z });
        }
        break;
      case 'add_assembly': {
        const members = instantiateAssembly(a.layout, {
          room: p.room,
          templates: workspace.assemblyPresets || [],
        });
        const placed =
          a.x == null && a.z == null
            ? placeInRoom(members, p.modules, p.room)
            : members.map((m) => ({ ...m, x: m.x + (a.x || 0), z: m.z + (a.z || 0) }));
        p.modules.push(...placed);
        break;
      }
      case 'apply_material': {
        const recipe = materialLibrary(workspace).find((v) => v.id === a.recipe || v.name === a.recipe);
        if (!recipe) throw Error('Unknown material recipe.');
        if (a.target === 'sheet') applyMaterialToSheet(p, recipe);
        else applyMaterialToModule(p, getCabinet(id).id, a.target, recipe);
        break;
      }
      case 'add_component':
      case 'edit_component':
      case 'remove_component': {
        const m = getCabinet(id);
        if (m.type !== 'custom') throw Error('Select a custom furniture piece.');
        const { component, ...fields } = changes;
        if (action.tool === 'add_component') m.components.push({ x: 0, y: 0, z: 0, ...fields, id: uid() });
        else {
          const i = byId(m.components, component);
          if (action.tool === 'edit_component') Object.assign(m.components[i], fields);
          else {
            m.components.splice(i, 1);
            delete m.partSettings?.['component-' + component];
          }
        }
        checkComponents(m.components);
        break;
      }
      case 'add_cabinet': {
        p.modules.push(makeModule(a.type, { x: nextX() + (isStoragePantry(a.type) ? 150 : 0), ...a }));
        break;
      }
      case 'edit_cabinet':
        Object.assign(getCabinet(id), changes);
        break;
      case 'remove_cabinet':
        p.modules.splice(p.modules.indexOf(getCabinet(id)), 1);
        break;
      case 'move_cabinet':
        Object.assign(getCabinet(id), changes);
        break;
      case 'copy_cabinet': {
        const original = getCabinet(id),
          copy = structuredClone(original);
        p.modules.push({ ...copy, id: uid(), name: copy.name + ' copy', x: nextX(), ...changes });
        break;
      }
      case 'edit_column': {
        const m = getCabinet(id),
          { column, ...settings } = changes;
        if (column > (m.sections ?? 1)) throw Error('Column exceeds cabinet section count.');
        const index = column - 1;
        m.cells ??= {};
        m.cells[index] = {
          shelves: m.shelves,
          drawers: m.drawers,
          rail: m.rail,
          ...m.cells[index],
          ...settings,
        };
        break;
      }
      case 'edit_panel': {
        const m = getCabinet(id),
          { panel, ...settings } = changes;
        const part = buildModule(m).panels.find((v) => v.key === panel || v.id === panel);
        if (!part) throw Error('Unknown panel in ' + m.name + ': ' + panel);
        m.partSettings ??= {};
        const previous = m.partSettings[part.key] || {},
          next = { ...previous, ...settings };
        for (const dim of ['width', 'height']) {
          const key = dim + 'Offset';
          if (part[dim] - (previous[key] || 0) + (next[key] || 0) < 1)
            throw Error('The offset removes the entire panel.');
        }
        m.partSettings[part.key] = next;
        break;
      }
      case 'replace_material': {
        let matched = false;
        for (const m of p.modules) {
          const original = buildModule(m);
          for (const c of m.components || [])
            if (c.material === a.from) {
              c.material = a.to;
              matched = true;
            }
          for (const key of ['material', 'frontMaterial', 'backMaterial', 'drawerMaterial']) {
            if (original.m[key] === a.from) {
              m[key] = a.to;
              matched = true;
            }
          }
          for (const panel of original.panels.filter((row) => row.material === a.from)) {
            m.partSettings ??= {};
            m.partSettings[panel.key] = { ...m.partSettings[panel.key], material: a.to };
            matched = true;
          }
        }
        for (const r of p.parts)
          if (r.material === a.from) {
            r.material = a.to;
            if (r.plannerOverrides?.material) r.plannerOverrides.material = a.to;
            matched = true;
          }
        if (p.settings.material === a.from) {
          p.settings.material = a.to;
          matched = true;
        }
        if (!matched) throw Error('Material does not appear in this project: ' + a.from);
        break;
      }
      case 'fit_niche': {
        const m = getCabinet(id),
          { wf, wc, hl, hr, scribe } = a,
          minW = Math.min(wf, wc),
          maxW = Math.max(wf, wc);
        if (minW < 2 * scribe + 2 * (m.thickness ?? 18) + 100)
          throw Error('The scribe allowance leaves too little cabinet space.');
        Object.assign(m, {
          width: maxW,
          height: Math.min(hl, hr),
          fillLeft: scribe,
          fillRight: scribe + maxW - minW,
          niche: { wf, wc, hl, hr, scribe },
          endLeft: false,
          endRight: false,
        });
        break;
      }
      case 'set_worktop_cutout': {
        const m = getCabinet(id),
          unit = buildModule(m),
          top = [...unit.panels, ...unit.bought].find((v) => v.cutout);
        if (!top) throw Error('Select a cabinet with a sink or hob and a worktop.');
        if (a.x + a.width > top.width || a.z + a.depth > top.height)
          throw Error('The cutout extends beyond the worktop.');
        m.cutout = changes;
        break;
      }
      case 'save_cabinet_preset': {
        p.cabinetPresets ??= [];
        if (p.cabinetPresets.some((x) => x.name === a.name))
          throw Error('A project preset already has that name.');
        if (p.cabinetPresets.length >= 100)
          throw Error('A project supports up to 100 saved cabinet presets.');
        p.cabinetPresets.push({ id: uid(), name: a.name, module: structuredClone(getCabinet(id)) });
        break;
      }
      case 'add_from_preset': {
        const { preset, ...opts } = a,
          record = [...(p.cabinetPresets || []), ...(workspace.cabinetPresets || [])].find(
            (r) => r.id === preset || r.name === preset,
          );
        if (!record) throw Error('Unknown cabinet preset: ' + preset);
        p.modules.push(
          makeModule(record.module.type, {
            ...structuredClone(record.module),
            id: uid(),
            x: nextX(),
            ...opts,
          }),
        );
        break;
      }
      case 'add_part':
        p.parts.push({
          id: uid(),
          qty: 1,
          rotate: true,
          edges: [false, false, false, false],
          material: p.settings.material,
          ...a,
        });
        break;
      case 'edit_part':
        editCutRow(p.parts[byId(p.parts, id)], changes);
        break;
      case 'remove_part':
        p.parts.splice(byId(p.parts, id), 1);
        break;
      case 'set_sheet':
        Object.assign(p.settings, a);
        break;
      case 'set_room': {
        const { alignCabinets, ...fields } = a;
        Object.assign(p.room, fields);
        if (alignCabinets) {
          const r = p.room;
          if (r.upperHeight <= r.wallHeight || r.upperHeight > r.height)
            throw Error('Check ceiling and wall cabinet reference heights.');
          for (const m of p.modules) {
            if (['wall', 'hood', 'openUpper'].includes(m.type)) {
              m.y = r.wallHeight;
              m.height = r.upperHeight - r.wallHeight;
            } else if (
              isStoragePantry(m.type) ||
              ['larder', 'drawerPantry', 'fridge', 'pullout'].includes(m.type)
            )
              m.height = r.upperHeight;
            else if (m.worktop !== 'none') m.height = r.workHeight - (m.topThickness ?? 30);
          }
        }
        break;
      }
      case 'add_room_feature':
        p.room.features.push({ id: uid(), sill: 0, ...a });
        break;
      case 'edit_room_feature':
        Object.assign(p.room.features[byId(p.room.features, id)], changes);
        break;
      case 'remove_room_feature':
        p.room.features.splice(byId(p.room.features, id), 1);
        break;
      case 'generate_report': {
        const result = projectReport(p, { ...a, ...(id ? { id: getCabinet(id).id } : {}) }, workspace);
        if (reports.reduce((n, r) => n + r.content.length, 0) + result.content.length > 4000000)
          throw Error('Reports exceed 4 MB. Request fewer outputs or scope the report to a cabinet.');
        reports.push(result);
        break;
      }
      case 'rename_project':
        p.name = a.name;
        break;
      case 'set_proposal': {
        p.offer ??= {};
        if (fixedAmounts(p.offer).some(([row, key]) => Number(row[key]) > 0)) {
          requireUsd(p.offer.currency || workspace.terms?.currency || unknownCurrency);
        }
        p.offer.currency = quoteCurrency;
        p.offer.options ??= [];
        const { client, option = 1, ...fields } = a;
        if (client) p.offer.client = client;
        if (option > p.offer.options.length + 1) throw Error('Add proposal options consecutively.');
        const item = p.offer.options[option - 1] ?? {
          id: uid(),
          name: 'Option ' + option,
          markup: 0,
          labor: 0,
          tax: 0,
          discount: 0,
          discountType: 'percent',
          display: 'summary',
          extras: [],
        };
        Object.assign(item, fields);
        if (item.discountType === 'percent' && item.discount > 100)
          throw Error('Percentage discounts must be at most 100%.');
        p.offer.options[option - 1] = item;
        break;
      }
      case 'generate_cut_list':
        regenerate(p);
        break;
    }
    if (p.parts.reduce((n, r) => n + Number(r.qty ?? 1), 0) > 1000 || p.modules.length > 150)
      throw Error('Project exceeds supported size.');
  }
  for (const f of p.room.features) {
    if (
      f.at + f.width > (['front', 'back'].includes(f.wall) ? p.room.width : p.room.depth) ||
      f.sill + f.height > p.room.height
    )
      throw Error('A room feature extends beyond the room.');
  }
  if (p.settings.width <= p.settings.margin * 2 || p.settings.height <= p.settings.margin * 2)
    throw Error('Edge trim consumes the sheet.');
  const changed = actions.some((a) => a.tool !== 'generate_report');
  return { project: changed ? p : structuredClone(project), reports, changed };
}
export function projectContext(p, stock = [], workspace = {}) {
  const plan = optimize(p.parts, p.settings, stock),
    design = buildProject(p);
  const panelIndex = design.modules.map(({ m, panels }) => ({
    cabinet: m.id,
    panels: panels.map((v) => ({ key: v.key, name: v.label, ...(v.notch ? { router: true } : {}) })),
  }));
  return {
    name: p.name,
    room: p.room,
    settings: p.settings,
    panelIndex,
    arrangements: (workspace.assemblyPresets || []).map(({ id, name }) => ({ id, name })),
    materials: materialLibrary(workspace).map(({ id, name, thickness }) => ({ id, name, thickness })),
    presets: [...(p.cabinetPresets || []), ...(workspace.cabinetPresets || [])].map(({ id, name }) => ({
      id,
      name,
    })),
    modules: p.modules.map((m) =>
      Object.fromEntries(
        ['id', 'name', 'type', 'components', ...Object.keys(moduleFields)]
          .filter((k) => m[k] !== undefined)
          .map((k) => [k, m[k]]),
      ),
    ),
    parts: p.parts.map((r) =>
      Object.fromEntries(
        ['id', 'name', 'width', 'height', 'qty', 'material', 'rotate', 'edges'].map((k) => [k, r[k]]),
      ),
    ),
    plan: {
      sheets: plan.sheets.length,
      fullSheets: plan.fullSheets,
      offcuts: plan.offcutsUsed,
      newSheets: plan.newSheets,
      placed: plan.placed,
      unplaced: plan.unplaced.length,
      waste: plan.waste,
      cutLength: plan.cutLength,
      edgeLength: plan.edgeLength,
    },
    warnings: design.warnings.slice(0, 30),
  };
}
