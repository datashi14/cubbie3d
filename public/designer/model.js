import { isStoragePantry } from './pantry.js';
import { cleanMm, fitEpsilon, rangesOverlap } from '../measurement.js';
import { startingPanels, buildCustom } from './custom.js';
import { drawerKits } from './drawer-kits.js';
import { combineRuns } from './runs.js';
import { shelfDeflection } from './sag.js';
import { buildReference, referenceTypes } from './references.js';
import { buildFrame, furnitureTypes } from './furniture.js';
// All production geometry uses millimetres. X is cabinet width, Y is height,
// and Z increases from the back to the front of an unrotated module.
export const presets = {
  bedReference: ['Bed', 1600, 1000, 2100, 0, 0, 0],
  sofaReference: ['Sofa', 2250, 860, 900, 0, 0, 0],
  armchairReference: ['Armchair', 830, 880, 880, 0, 0, 0],
  custom: ['Custom furniture', 800, 750, 450, 0, 0, 0],
  blindBase: ['Blind corner base', 1100, 870, 560, 1, 0, 0],
  doubleBase: ['Double-door base', 900, 870, 560, 2, 0, 1],
  openUpper: ['Open upper cabinet', 600, 720, 340, 0, 0, 2],
  closetTower: ['Hanging closet tower', 800, 2100, 550, 0, 0, 0],
  closetShelves: ['Closet shelf tower', 600, 2100, 550, 0, 0, 5],
  diningTable: ['Dining table', 1500, 750, 850, 0, 0, 0],
  coffeeTable: ['Coffee table', 1000, 430, 580, 0, 0, 0],
  diningChair: ['Dining chair', 450, 850, 480, 0, 0, 0],
  bench: ['Entry bench', 1100, 450, 400, 0, 0, 0],
  base: ['Base cabinet', 600, 870, 560, 1, 0, 1],
  openPulloutBase: ['Open pull-out base · doors later', 762, 870, 609.6, 2, 2, 0],
  drawers: ['Drawer bank', 600, 870, 560, 0, 3, 0],
  sink: ['Sink base', 800, 870, 560, 2, 0, 0],
  oven: ['Oven base', 600, 870, 580, 0, 0, 0],
  dishwasher: ['Dishwasher opening', 600, 870, 560, 1, 0, 0],
  splitPantry: ['Tall pantry · half shelves, half pull-outs', 914.4, 2133.6, 609.6, 2, 3, 3],
  trayPantry: ['Tall pantry · full-height pull-outs', 914.4, 2133.6, 609.6, 2, 6, 4],
  larderStorage: ['Tall pantry with door racks', 914.4, 2133.6, 609.6, 2, 3, 4],
  drawerPantry: ['Tall pantry with pull-out drawers', 609.6, 2133.6, 584.2, 0, 6, 0],
  larder: ['Tall pantry', 600, 2200, 580, 2, 0, 5],
  fridge: ['Fridge housing', 700, 2200, 650, 0, 0, 0],
  wall: ['Wall cabinet', 800, 720, 340, 2, 0, 2],
  hood: ['Hood housing', 600, 500, 340, 2, 0, 0],
  island: ['Kitchen island', 1200, 870, 680, 2, 0, 1],
  wardrobe: ['Fitted wardrobe', 1200, 2200, 600, 2, 0, 1],
  bookcase: ['Bookcase', 900, 1850, 320, 0, 0, 4],
  hall: ['Hall cabinet', 700, 1900, 420, 1, 0, 2],
  chest: ['Chest of drawers', 800, 900, 480, 0, 4, 0],
  tv: ['Media console', 1400, 420, 400, 2, 0, 1],
  pullout: ['Pull-out pantry', 300, 2100, 580, 1, 0, 0],
};
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
export const r1 = (n) => Math.round(n * 10) / 10;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export function makeModule(type = 'base', values = {}) {
  if (!Object.hasOwn(presets, type)) type = 'base';
  const [name, width, height, depth, doors, drawers, shelves] = presets[type];
  const hanging = ['wall', 'hood', 'openUpper', 'tv'].includes(type);
  const kitchen = [
    'base',
    'openPulloutBase',
    'blindBase',
    'doubleBase',
    'drawers',
    'sink',
    'oven',
    'dishwasher',
    'island',
  ].includes(type);
  return {
    id: uid(),
    type,
    name,
    width,
    height,
    depth,
    doors,
    drawers,
    shelves,
    x: 0,
    y: hanging ? 1450 : 0,
    z: 0,
    angle: 0,
    thickness: 18,
    backThickness: 6,
    material: 'Birch plywood',
    frontMaterial: 'Natural oak',
    backMaterial: 'Hardboard',
    color: '#d6b383',
    frontColor: '#bc8d60',
    back: 'overlay',
    legHeight: hanging ? 0 : kitchen ? 100 : 0,
    plinth: kitchen,
    worktop: kitchen ? 'laminate' : 'none',
    topThickness: 30,
    sections: 1,
    adjustable: true,
    rail: type === 'wardrobe' || type === 'closetTower',
    joint: 'screw',
    hand: type === 'blindBase' ? 'right' : 'left',
    inset: false,
    gap: 2,
    handle: 'bar',
    pullout: type === 'pullout',
    innerDrawer: false,
    runner: 'Side mount',
    appliance:
      { sink: 'Sink', oven: 'Oven', hood: 'Hood', dishwasher: 'Dishwasher', fridge: 'Refrigerator' }[type] ??
      'None',
    endLeft: false,
    endRight: false,
    fillLeft: 0,
    fillRight: 0,
    light: false,
    pelmet: 0,
    splash: 0,
    load: 30,
    legMode: 'auto',
    overhang: 20,
    backset: 12,
    topBox: 0,
    modulus: 4000,
    creep: 1,
    rearSupport: false,
    centreSupport: false,
    lamination: 1,
    drawerMaterial: 'Drawer board 16 mm',
    hinge: 'Concealed 35 mm',
    pullSpacing: 96,
    pullHeight: 72,
    pullInset: 38,
    pullOrientation: 'auto',
    edgePullPosition: 'top',
    golaPosition: 'top',
    paintRAL: '',
    sheen: 'Matt',
    ...(Object.hasOwn(referenceTypes, type)
      ? {
          color: { bedReference: '#ad947c', sofaReference: '#829585', armchairReference: '#b28e72' }[type],
          back: 'none',
        }
      : {}),
    ...(type === 'openPulloutBase'
      ? { thickness: 19.05, backThickness: 6.35, doorsDeferred: true, drawersBehindDoors: true }
      : {}),
    ...(isStoragePantry(type)
      ? {
          thickness: 19.05,
          backThickness: 6.35,
          legHeight: 101.6,
          plinth: true,
          gap: 3.175,
          pantryDrawerZone: type === 'splitPantry' ? 965 : 660,
          pantryLayout: type === 'trayPantry' ? 'drawers' : 'split',
          pantryRackCount: type === 'larderStorage' ? 4 : 0,
          doorsDeferred: type !== 'larderStorage',
          pantryRackDepth: 89,
          pantryFrontStyle: 'shaker',
          color: '#a4a494',
          frontColor: '#929382',
          material: 'Paint-grade MDF',
          frontMaterial: 'Paint-grade MDF',
        }
      : {}),
    ...(type === 'drawerPantry'
      ? { thickness: 19.05, backThickness: 6.35, legHeight: 101.6, plinth: true, gap: 3.175 }
      : {}),
    ...(type === 'blindBase' ? { blindWidth: 620 } : {}),
    ...(furnitureTypes.includes(type)
      ? {
          back: 'none',
          legInset: type === 'diningChair' ? 0 : 25,
          apronHeight: type === 'diningChair' ? 65 : 80,
          ...(type === 'diningChair' ? { seatHeight: 450 } : {}),
        }
      : {}),
    ...(type === 'custom'
      ? {
          components: startingPanels(
            values.width ?? width,
            values.height ?? height,
            values.depth ?? depth,
            values.thickness ?? 18,
          ),
          back: 'none',
        }
      : {}),
    ...values,
    type,
  };
}
export const defaultRoom = () => ({
  width: 4200,
  depth: 3200,
  height: 2500,
  workHeight: 900,
  wallHeight: 1450,
  upperHeight: 2200,
  continuousRuns: false,
  worktopBlank: 4100,
  stoneBlank: 3000,
  plinthBlank: 2600,
  pelmetBlank: 2600,
  features: [],
});
export function footprint(m) {
  const side = ((m.angle % 180) + 180) % 180 === 90;
  return {
    x: Number(m.x ?? 0),
    z: Number(m.z ?? 0),
    width: Number(side ? m.depth : m.width),
    depth: Number(side ? m.width : m.depth),
  };
}
export function worldPoint(m, [x, y, z]) {
  switch (((m.angle % 360) + 360) % 360) {
    case 90:
      return [m.x + m.depth - z, m.y + y, m.z + x];
    case 180:
      return [m.x + m.width - x, m.y + y, m.z + m.depth - z];
    case 270:
      return [m.x + z, m.y + y, m.z + m.width - x];
    default:
      return [m.x + x, m.y + y, m.z + z];
  }
}
// A simply supported, uniform rectangular beam approximation; wood properties
// vary by product and this result is advisory, in mm.
export function shelfSag(span, depth, thickness, load = 30, modulus = 4000) {
  const pressure = ((Math.max(0, load) + (650 * thickness) / 1000) * 9.81) / 1e6;
  return r1((5 * pressure * depth * span ** 4) / ((384 * modulus * depth * thickness ** 3) / 12));
}
export function buildModule(input) {
  const m = makeModule(input.type, input),
    panels = [],
    solids = [],
    hardware = [],
    bought = [],
    warnings = [];
  // Normalize old/imported projects without mutating their saved values.
  for (const key of [
    'width',
    'height',
    'depth',
    'thickness',
    'backThickness',
    'doors',
    'drawers',
    'shelves',
    'sections',
    'legHeight',
    'fillLeft',
    'fillRight',
    'topBox',
    'topThickness',
    'gap',
    'x',
    'y',
    'z',
    'angle',
    'pelmet',
    'splash',
    'load',
    'overhang',
    'backset',
  ]) {
    m[key] = Number.isFinite(Number(m[key])) ? Number(m[key]) : 0;
  }
  for (const key of ['seatHeight', 'apronHeight', 'legInset', 'blindWidth']) {
    if (Object.hasOwn(m, key)) m[key] = Number(m[key]);
  }
  const W = m.width,
    H = m.height,
    D = m.depth,
    t = m.thickness,
    g = m.gap;
  const addWarn = (text) => warnings.push({ moduleId: m.id, text: m.name + ' · ' + text });
  const addHardware = (sku, name, qty) => {
    if (qty > 0) hardware.push({ moduleId: m.id, sku, name, qty });
  };
  const solid = (name, x, y, z, w, h, d, color, options = {}) => {
    if (Math.min(w, h, d) <= 0) return;
    const s = {
      name,
      x,
      y,
      z,
      w,
      h,
      d,
      color,
      moduleId: m.id,
      componentId: m.id + ':solid:' + solids.length,
      ...options,
    };
    solids.push(s);
    return s;
  };
  const exactCuts =
    m.cutPrecision === 'exact' ||
    m.type === 'custom' ||
    [
      'width',
      'height',
      'depth',
      'thickness',
      'backThickness',
      'gap',
      'legHeight',
      'fillLeft',
      'fillRight',
      'backset',
      'seatHeight',
      'apronHeight',
      'legInset',
      'blindWidth',
      'topThickness',
      'overhang',
      'splash',
      'pelmet',
      'topBox',
    ].some((key) => Number.isFinite(m[key]) && !Number.isInteger(m[key]));
  function board(key, name, axis, x, y, z, w, h, d, opts = {}) {
    if (Math.min(w, h, d) < 1) {
      addWarn(name + ' has insufficient clearance');
      return null;
    }
    const override = m.partSettings?.[key] ?? {};
    const dw = Number(override.widthOffset) || 0,
      dh = Number(override.heightOffset) || 0;
    if (axis === 'xy') {
      w += dw;
      h += dh;
    } else if (axis === 'zy') {
      d += dw;
      h += dh;
    } else {
      w += dw;
      d += dh;
    }
    [w, h, d] = [w, h, d].map(cleanMm);
    if (Math.min(w, d, h) < 1) {
      addWarn(name + ' offsets produce an empty part');
      return null;
    }
    const [width, height, thickness] = axis === 'xy' ? [w, h, d] : axis === 'zy' ? [d, h, w] : [w, d, h];
    const material = override.material ?? opts.material ?? m.material;
    const caseStock =
      !override.material && material === m.material && opts.kind !== 'front' && opts.kind !== 'back';
    const recipeGrain =
      !override.material && opts.kind === 'back' ? m.backGrain : caseStock ? m.caseGrain : undefined;
    const panel = {
      id: m.id + ':' + key,
      key,
      moduleId: m.id,
      name: m.name + ' / ' + name,
      label: name,
      width,
      height,
      thickness,
      qty: 1,
      grain:
        override.grain ??
        opts.grain ??
        (axis === 'zy' || key.startsWith('door') || key.startsWith('fill') ? 'height' : 'width'),
      rotate: override.rotate ?? (recipeGrain ? recipeGrain === 'none' : (opts.rotate ?? false)),
      edges:
        override.edges ??
        opts.edges ??
        (axis === 'zy' ? [false, true, false, false] : [true, false, false, false]),
      material,
      band: override.band ?? (caseStock ? (m.caseBand ?? '') : ''),
      holes: [],
      ops: [],
      axis,
    };
    if (dw || dh) {
      panel.ops.push({
        kind: 'Edited face',
        note: 'Verify all hole datums after changing the panel envelope.',
      });
      addWarn(name + ' has a manual offset; check clearances and bore positions');
    }
    const ral = override.paintRAL ?? (opts.kind === 'front' ? m.paintRAL : '');
    if (ral) {
      panel.paint = { ral, sheen: override.sheen ?? m.sheen };
      panel.ops.push({ kind: 'Paint', note: 'RAL ' + ral + ' / ' + panel.paint.sheen });
    }
    panels.push(panel);
    solid(name, x, y, z, w, h, d, opts.color ?? m.color, {
      panelId: panel.id,
      kind: opts.kind ?? 'case',
      motion: opts.motion,
    });
    return panel;
  }
  function machiningLength(panel) {
    return exactCuts || [panel.width, panel.height, m.pullSpacing].some((value) => !Number.isInteger(value))
      ? cleanMm
      : r1;
  }
  function drill(panel, x, y, diam, depth, kind, face = 'inside', mateKey) {
    if (!panel) return;
    const orientation = ['left edge', 'right edge', 'top edge', 'bottom edge'].includes(face);
    const maxX = orientation ? panel.thickness : panel.width;
    const maxY = face === 'top edge' || face === 'bottom edge' ? panel.width : panel.height;
    if (
      x + fitEpsilon < diam / 2 ||
      y + fitEpsilon < diam / 2 ||
      x > maxX - diam / 2 + fitEpsilon ||
      y > maxY - diam / 2 + fitEpsilon
    ) {
      addWarn(panel.label + ' needs a revised ' + kind + ' position');
      return;
    }
    const length = machiningLength(panel);
    panel.holes.push({
      x: length(x),
      y: length(y),
      diam,
      depth,
      kind,
      face,
      ...(mateKey ? { mateKey } : {}),
    });
  }
  if (Object.hasOwn(referenceTypes, m.type)) {
    buildReference(m, solid);
    return { m, panels, solids, hardware, bought, warnings };
  }
  if (m.type === 'custom') {
    buildCustom(m, board, addWarn);
    return { m, panels, solids, hardware, bought, warnings };
  }
  if (Math.min(W, H, D) < 80 || t < 6 || 2 * t >= Math.min(W, D, H)) {
    addWarn('Invalid carcass dimensions');
    return { m, panels, solids, hardware, bought, warnings };
  }
  if (furnitureTypes.includes(m.type)) {
    buildFrame(m, board, addWarn);
    return { m, panels, solids, hardware, bought, warnings };
  }
  const leg = clamp(m.legHeight, 0, H / 2),
    backT = m.back === 'none' ? 0 : Math.max(1, m.backThickness);
  const left = (m.endLeft ? t : 0) + m.fillLeft,
    right = (m.endRight ? t : 0) + m.fillRight;
  const boxW = W - left - right,
    inside = boxW - 2 * t,
    boxH = H - leg;
  const insetBack = m.back === 'groove',
    backStart = insetBack ? m.backset : 0;
  const sideStart = m.back === 'overlay' ? backT : 0,
    usableD = D - backT - (insetBack ? m.backset : 0);
  const storagePantry = isStoragePantry(m.type);
  const fullDrawerPantry = storagePantry && m.pantryLayout === 'drawers';
  const upperShelves = !storagePantry || !['open', 'drawers'].includes(m.pantryLayout);
  const internalDrawers = storagePantry || (m.drawersBehindDoors && m.doors > 0);
  const anyDrawers = m.drawers > 0 || Object.values(m.cells ?? {}).some((cell) => cell?.drawers > 0);
  const drawerZone =
    internalDrawers && anyDrawers
      ? clamp(
          storagePantry
            ? fullDrawerPantry
              ? (boxH - 2 * t) * 0.98
              : Number(m.pantryDrawerZone) || 660
            : (boxH - 2 * t) *
                (m.type === 'openPulloutBase' &&
                !m.shelves &&
                !Object.values(m.cells ?? {}).some((cell) => cell?.shelves > 0)
                  ? 0.96
                  : 0.48),
          0,
          Math.max(0, boxH - 2 * t),
        )
      : 0;
  const rackCount =
    storagePantry && upperShelves ? clamp(Math.floor(Number(m.pantryRackCount) || 0), 0, 8) : 0;
  const rackDepth = rackCount ? clamp(Number(m.pantryRackDepth) || 89, 25, 160) : 0;
  const storage = m.pantryStorage ?? {};
  const parseStorage = (key, defaults) =>
    Object.fromEntries(
      Object.entries(defaults).map(([field, value]) => [
        field,
        Number.isFinite(storage[key]?.[field]) ? storage[key][field] : value,
      ]),
    );
  const deepestRack = rackCount
    ? Math.max(
        rackDepth,
        ...Object.entries(storage)
          .filter(([key]) => {
            const match = /^rack-(\d+)-(\d+)-base$/.exec(key);
            return match && Number(match[1]) < m.doors && Number(match[2]) < rackCount;
          })
          .map(([, dims]) => Number(dims?.depth) || 0),
      )
    : 0;
  const storageChecks = [];
  const describeStorage = (panel, group, defaults, checks, settingsKey = panel?.key) => {
    if (!panel) return;
    panel.pantryStorage = { group, defaults, settingsKey };
    if (checks) storageChecks.push({ ...checks, name: panel.label, group });
  };
  const doorZ = m.inset ? D - t : D;
  const shelfDepth = storagePantry
    ? Math.min(usableD - 8, doorZ - backStart - backT - deepestRack - 25)
    : usableD - 8;
  const openAppliance = ['Dishwasher', 'Oven', 'Refrigerator'].includes(m.appliance);
  const emptyBay = m.appliance === 'Dishwasher';
  const front = {
    edges: [true, true, true, true],
    material: m.frontMaterial,
    color: m.frontColor,
    kind: 'front',
  };
  function hw(name, x, y, z, w, h, d, motion) {
    solid(name, x, y, z, w, h, d, '#585852', { kind: 'hardware', motion });
  }
  function fitHandle(panel, x, y, z, motion, hingeRight) {
    if (!panel) return;
    const drawer = hingeRight === undefined;
    const style = m.handle;
    if (style === 'push') {
      addHardware('OPEN', 'Push latch', 1);
      return;
    }
    if (!['bar', 'knob', 'cup', 'edgePull'].includes(style)) return;
    const inset = Number(m.pullInset ?? 38);
    const twoHorizontal = style === 'cup' || (style === 'bar' && m.pullOrientation === 'horizontal');
    const effectiveInset = twoHorizontal ? Math.max(inset, Number(m.pullSpacing) / 2 + 4) : inset;
    const px = drawer ? panel.width / 2 : hingeRight ? effectiveInset : panel.width - effectiveInset;
    const py = panel.height * (Number(m.pullHeight ?? 72) / 100);
    if (style === 'edgePull') {
      const width = Math.min(100, panel.width - 8);
      if (width <= 0) return;
      const edgeY = m.edgePullPosition === 'bottom' ? y : y + panel.height - 8;
      hw(
        'Edge pull',
        x + clamp(px - width / 2, 0, panel.width - width),
        edgeY,
        z + panel.thickness,
        width,
        8,
        16,
        motion,
      );
      addHardware('EDGE-PULL', 'Edge pull', 1);
      panel.ops.push({
        kind: 'Edge pull',
        note:
          'Fit on the ' + m.edgePullPosition + ' edge. Transfer fixing positions from the purchased pull.',
      });
      return;
    }
    const vertical =
      style === 'bar' && (m.pullOrientation === 'vertical' || (m.pullOrientation === 'auto' && !drawer));
    const spacing = style === 'knob' ? 0 : Number(m.pullSpacing);
    const width = vertical || style === 'knob' ? (style === 'knob' ? 24 : 10) : spacing + 4;
    const height = vertical ? spacing + 4 : style === 'knob' ? 24 : style === 'cup' ? 25 : 10;
    const label = { bar: 'Bar pull', knob: 'Knob', cup: 'Cup pull' }[style];
    const marks = spacing ? [-spacing / 2, spacing / 2] : [0];
    const edgeX = vertical ? 0 : spacing / 2,
      edgeY = vertical ? spacing / 2 : 0;
    if (
      px - edgeX < 2.5 ||
      px + edgeX > panel.width - 2.5 ||
      py - edgeY < 2.5 ||
      py + edgeY > panel.height - 2.5
    ) {
      addWarn(panel.label + ' handle fixing positions fall outside the front');
    } else
      for (const offset of marks)
        drill(
          panel,
          px + (vertical ? 0 : offset),
          py + (vertical ? offset : 0),
          5,
          panel.thickness,
          'Handle fixing',
        );
    hw(
      label,
      x + px - width / 2,
      y + py - height / 2,
      z + panel.thickness,
      width,
      height,
      style === 'knob' ? 20 : 14,
      motion,
    );
    addHardware({ bar: 'PULL', knob: 'KNOB', cup: 'CUP-PULL' }[style], label, 1);
  }
  let sides = [];
  if (!emptyBay) {
    sides = [
      board('l', 'Left side', 'zy', left, leg, sideStart, t, boxH, D - sideStart),
      board('r', 'Right side', 'zy', W - right - t, leg, sideStart, t, boxH, D - sideStart),
    ];
    const bottom = board('floor', 'Bottom', 'xz', left + t, leg, sideStart, inside, t, D - sideStart);
    const isRails = !['none', ''].includes(m.worktop);
    const underTop = [];
    if (isRails) {
      if (m.appliance !== 'Hob')
        for (const [key, z] of [
          ['rear', sideStart],
          ['front', D - 80],
        ])
          underTop.push(
            board(key + 'rail', key + ' rail', 'xz', left + t, H - t, z, inside, t, Math.min(80, D / 3), {
              kind: 'rail',
            }),
          );
    } else underTop.push(board('cap', 'Top', 'xz', left + t, H - t, sideStart, inside, t, D - sideStart));
    // Side broad-face coordinates run back to front and bottom to top.
    for (const [part, bottomY, zStart, d] of [
      [bottom, t / 2, 0, D - sideStart],
      ...underTop
        .filter(Boolean)
        .map((p) => [p, boxH - t / 2, p.key === 'frontrail' ? D - sideStart - p.height : 0, p.height]),
    ]) {
      if (!part) continue;
      const marks = d >= 140 ? [32, d - 32] : [d / 2];
      const cam = m.joint === 'cam';
      for (const [si, side] of sides.entries()) {
        if (!side) continue;
        for (const k of marks) {
          drill(
            side,
            zStart + k,
            bottomY,
            cam ? 5 : 7,
            cam ? 12 : t,
            cam ? 'Cam stud pilot' : 'Joint clearance',
            cam ? 'inside' : 'outside',
            part.key,
          );
          // XZ panels use x for width and front/back depth along the left/right edge.
          drill(
            part,
            t / 2,
            k,
            cam ? 8 : 5,
            cam ? 28 : 36,
            cam ? 'Cam stud bore' : 'Screw pilot',
            si ? 'right edge' : 'left edge',
            side.key,
          );
          if (cam) drill(part, si ? part.width - 24 : 24, k, 15, 12, 'Cam housing', 'inside', side.key);
        }
      }
      addHardware(cam ? 'CAM-15' : 'SCREW-7', cam ? 'Cam and stud set' : 'Carcass screw', marks.length * 2);
    }
    if (insetBack)
      for (const p of [...sides, bottom, ...underTop].filter(Boolean))
        p.ops.push({
          kind: 'Back groove',
          note:
            'At ' + m.backset + ' mm from rear edge, ' + backT + ' mm wide × 5 mm deep. Check stopped ends.',
        });
    if (m.back !== 'none' && m.appliance !== 'Sink')
      board(
        'back',
        'Back panel',
        'xy',
        insetBack ? left + t - 5 : left,
        insetBack ? leg + t - 5 : leg,
        backStart,
        insetBack ? inside + 10 : boxW,
        insetBack ? boxH - 2 * t + 10 : boxH,
        backT,
        {
          material: m.backMaterial,
          color: m.backColor ?? '#b8ae98',
          kind: 'back',
          edges: [false, false, false, false],
          rotate: true,
        },
      );
    const col = clamp(Math.floor(m.sections) || 1, 1, 8),
      cell = (inside - (col - 1) * t) / col;
    for (let i = 1; i < col; i++)
      board(
        'div' + i,
        'Divider ' + i,
        'zy',
        left + t + i * cell + (i - 1) * t,
        leg + t,
        backStart + backT,
        t,
        boxH - 2 * t,
        usableD,
      );
    function estimateShelf(panel, pins) {
      panel.deflection = shelfDeflection(panel.width, panel.height, panel.thickness, {
        load: m.load,
        modulus: m.modulus,
        creep: m.creep,
        pins,
        rear: m.rearSupport,
        centre: m.centreSupport,
        lamination: m.lamination,
      });
      panel.sag = panel.deflection.max;
    }
    const dividerAt = (i) => panels.find((p) => p.key === 'div' + i);
    for (let c = 0; c < col; c++) {
      const cx = left + t + c * (cell + t);
      const sections = m.cells?.[c] ?? {};
      const shelves = upperShelves ? clamp(Math.floor(sections.shelves ?? m.shelves), 0, 30) : 0;
      const drawers = clamp(Math.floor(sections.drawers ?? m.drawers), 0, 20);
      const available = boxH - 2 * t;
      const railOn = sections.rail ?? m.rail;
      let mountingHeight = drawerZone;
      if (internalDrawers && drawers > 0 && shelves > 0 && m.drawerDivider !== false) {
        const key = 'pantry-divider-' + c;
        const defaults = { thickness: t };
        const { thickness } = parseStorage(key, defaults);
        const separator = board(
          key,
          'Shelf above drawers',
          'xz',
          cx,
          leg + t + drawerZone - thickness,
          backStart + backT,
          cell,
          thickness,
          shelfDepth,
          { kind: 'shelf' },
        );
        if (separator) {
          mountingHeight -= thickness;
          estimateShelf(separator, false);
          describeStorage(separator, 'Fixed shelf · column ' + (c + 1), defaults);
        }
      }
      if (!openAppliance)
        for (let n = 0; n < shelves; n++) {
          const shelfKey = 'sh' + c + '-' + n;
          const defaults = {
            elevation: leg + t + drawerZone + ((n + 1) * (available - drawerZone)) / (shelves + 1) - t / 2,
            depth: shelfDepth,
          };
          const { elevation: y, depth } = storagePantry ? parseStorage(shelfKey, defaults) : defaults;
          if (storagePantry && depth > shelfDepth + fitEpsilon)
            addWarn('Shelf ' + (c + 1) + '.' + (n + 1) + ' projects into the door rack clearance');
          const shelf = board(
            shelfKey,
            'Shelf ' + (c + 1) + '.' + (n + 1),
            'xz',
            cx,
            y,
            backStart + backT,
            cell,
            t,
            depth,
            { kind: 'shelf' },
          );
          if (storagePantry) describeStorage(shelf, 'Shelves · column ' + (c + 1), defaults, {
            y,
            height: t,
            min: leg + t + drawerZone,
            max: H - t,
          });
          if (!shelf) continue;
          estimateShelf(shelf, m.adjustable);
          if (cell > 50 * t && n === 0) addWarn('Shelf span exceeds 50 board thicknesses');
          if (m.adjustable) {
            addHardware('PIN-5', '5 mm shelf pin', 4);
            for (const [post, face] of [
              [c === 0 ? sides[0] : dividerAt(c), 'inside'],
              [c === col - 1 ? sides[1] : dividerAt(c + 1), c === col - 1 ? 'inside' : 'outside'],
            ]) {
              const isSide = sides.includes(post),
                offsetY = isSide ? leg : leg + t,
                offsetZ = isSide ? sideStart : backStart + backT;
              for (const z of [backStart + backT + 37, backStart + backT + depth - 29])
                drill(
                  post,
                  z - offsetZ,
                  y - offsetY - 2.5,
                  5,
                  Math.min(t - 2, 12),
                  'Shelf pin',
                  face,
                  shelf.key,
                );
            }
          } else addHardware('BRACKET-S', 'Fixed shelf bracket', 4);
        }
      if (railOn) {
        hw('Clothes rail', cx, Math.max(leg + t, H - 130), D / 2, cell, 24, 24);
        addHardware('RAIL', 'Wardrobe rail and sockets', 1);
      }
      if (drawers > 0 && !openAppliance) {
        const unit = (internalDrawers ? drawerZone : available) / drawers;
        // Set mounting panels inboard to clear the opened leaves and hinges.
        const spacer = internalDrawers ? 2 * t : 0;
        const drawerX = cx + spacer;
        const drawerWidth = cell - 2 * spacer;
        const mounting = internalDrawers
          ? [cx, cx + cell - spacer].map((x, side) => {
              const plies = [x, x + t].map((offset, ply) =>
                board(
                  'pantry-mount-' + c + '-' + side + '-' + ply,
                  'Drawer mounting panel ply',
                  'zy',
                  offset,
                  leg + t,
                  backStart + backT,
                  t,
                  mountingHeight,
                  doorZ - backStart - backT - 30,
                  { edges: [false, false, false, false] },
                ),
              );
              if (plies.every(Boolean) && !plies.some((p) => p.ops.some((op) => op.kind === 'Edited face'))) {
                const [first, second] = plies;
                first.glueRegions = [
                  {
                    face: 'Mating face toward second ply',
                    x: 0,
                    y: 0,
                    width: first.width,
                    height: first.height,
                    mateKey: second.key,
                    label: 'Laminate the mounting pair',
                    mateFace: 'Mating face toward first ply',
                  },
                ];
              }
              return plies[side === 0 ? 1 : 0];
            })
          : [];

        for (let n = 0; n < drawers; n++) {
          const frontKey = 'df' + c + '-' + n;
          const drawerSettingsKey = fullDrawerPantry ? 'full-' + frontKey : frontKey;
          const defaults = {
            elevation: leg + t + n * unit + g / 2,
            height: Math.min(fullDrawerPantry ? 165 : 130, unit - 22) - g,
          };
          const dimensions = storagePantry ? parseStorage(drawerSettingsKey, defaults) : defaults;
          const y = internalDrawers ? dimensions.elevation - g / 2 : leg + t + n * unit,
            slide = { slide: true, travel: 0, ...(internalDrawers ? { pantryDrawer: true } : {}) },
            pantry = m.type === 'drawerPantry' || internalDrawers,
            drawerFaceZ = internalDrawers ? doorZ - 32 : pantry && m.inset ? D - t : D,
            drawerDepth = usableD - (D - drawerFaceZ),
            overlay = m.type === 'drawerPantry' && !m.inset ? t : 0,
            frontWidth = drawerWidth - g + 2 * overlay,
            frontH = internalDrawers ? dimensions.height : unit - g - (m.handle === 'gola' ? 30 : 0);
          const frontY =
            y + g / 2 + (!internalDrawers && m.handle === 'gola' && m.golaPosition === 'bottom' ? 30 : 0);
          const kit = Object.hasOwn(drawerKits, m.runner) ? drawerKits[m.runner] : null;
          const automaticRunner = kit
            ? kit.lengths.filter((length) => length + kit.clearance <= drawerDepth).at(-1)
            : Math.floor((drawerDepth - 30) / 50) * 50;
          const requestedRunner = storage[drawerSettingsKey]?.runnerLength;
          const supportedLength = kit ? kit.lengths.includes(requestedRunner) : requestedRunner >= 200 && requestedRunner % 50 === 0;
          const runnerLength = supportedLength && requestedRunner <= automaticRunner ? requestedRunner : automaticRunner;
          if (requestedRunner != null && runnerLength !== requestedRunner)
            addWarn('Drawer ' + (n + 1) + ' uses an automatic runner length because the requested length does not fit');
          const drawerFront = board(
            frontKey,
            'Drawer front ' + (c + 1) + '.' + (n + 1),
            'xy',
            drawerX + g / 2 - overlay,
            frontY,
            drawerFaceZ,
            frontWidth,
            frontH,
            t,
            { ...front, motion: slide },
          );
          describeStorage(
            drawerFront,
            'Drawers · column ' + (c + 1),
            { ...(storagePantry ? defaults : {}), runnerLength: Math.max(0, automaticRunner ?? 0) },
            storagePantry ? {
              y: dimensions.elevation,
              height: Math.max(frontH, 12 + t + Math.min(unit - 42, fullDrawerPantry ? 135 : 115)),
              min: leg + t,
              max: leg + t + drawerZone - t,
            } : undefined,
            drawerSettingsKey,
          );
          if (kit) {
            const nl = runnerLength;
            if (
              !nl ||
              frontH < kit.height + 18 ||
              drawerWidth - Math.max(kit.bottomAllowance, kit.backAllowance) < 1
            ) {
              addWarn(m.runner + ' does not fit drawer ' + (n + 1));
              continue;
            }
            slide.travel = nl;
            const bottomW = drawerWidth - kit.bottomAllowance,
              backW = drawerWidth - kit.backAllowance,
              bottomD = nl - kit.lengthAllowance,
              by = y + 12,
              bz = drawerFaceZ - bottomD;
            const exact = { kind: 'drawer', motion: slide, material: m.drawerMaterial };
            board(
              'db' + c + '-' + n,
              'Drawer bottom',
              'xz',
              drawerX + (drawerWidth - bottomW) / 2,
              by,
              bz,
              bottomW,
              16,
              bottomD,
              exact,
            );
            board(
              'de' + c + '-' + n + 'B',
              'Drawer back',
              'xy',
              drawerX + (drawerWidth - backW) / 2,
              by + 16,
              bz,
              backW,
              kit.backH,
              16,
              exact,
            );
            for (const xx of [drawerX + 5, drawerX + drawerWidth - 15])
              hw('Metal drawer side', xx, by, bz, 10, kit.height, nl, slide);
            addHardware('KIT-' + m.runner + '-' + nl, m.runner + ' kit, ' + nl + ' mm', 1);
            if (kit.sync && drawerWidth > 600) addHardware('SINCRO-ROD', 'Drawer synchronization rod', 1);
            const f = panels.find((v) => v.key === 'df' + c + '-' + n);
            f?.ops.push({
              kind: 'Runner kit',
              note:
                'Use the fixing jig and installation drawing supplied with ' + m.runner + ' ' + nl + ' mm.',
            });
            if (!internalDrawers)
              fitHandle(drawerFront, drawerX + g / 2 - overlay, y + g / 2, drawerFaceZ, slide);
            continue;
          }
          const bw = drawerWidth - 26,
            bd = runnerLength,
            bh = Math.min(
              internalDrawers ? unit - 42 : frontH - 25,
              internalDrawers ? (fullDrawerPantry ? 135 : 115) : 180,
            );
          if (bd < 200 || bh < 60 || bw - 2 * t < 1) {
            addWarn('Drawer ' + (n + 1) + ' lacks runner or box clearance');
            continue;
          }
          slide.travel = bd;
          const bx = drawerX + 13,
            bz = drawerFaceZ - bd,
            by = y + 12;
          const drawerBottom = board('db' + c + '-' + n, 'Drawer bottom', 'xz', bx, by, bz, bw, t, bd, {
            kind: 'drawer',
            motion: slide,
          });
          for (const [k, x] of [
            ['L', bx],
            ['R', bx + bw - t],
          ])
            board('ds' + c + '-' + n + k, 'Drawer side ' + k, 'zy', x, by + t, bz, t, bh, bd, {
              kind: 'drawer',
              motion: slide,
            });
          for (const [k, z] of [
            ['B', bz],
            ['F', drawerFaceZ - t],
          ])
            board('de' + c + '-' + n + k, 'Drawer box end ' + k, 'xy', bx + t, by + t, z, bw - 2 * t, bh, t, {
              kind: 'drawer',
              motion: slide,
            });
          if (drawerBottom) {
            const w = drawerBottom.width,
              d = drawerBottom.height;
            const key = c + '-' + n;
            // The side walls sit on the wide faces along the two outer strips.
            // The front and rear ends fit between the side walls.
            drawerBottom.glueRegions = [
              { x: 0, y: 0, width: t, height: d, mateKey: 'ds' + key + 'L' },
              { x: w - t, y: 0, width: t, height: d, mateKey: 'ds' + key + 'R' },
              { x: t, y: 0, width: w - 2 * t, height: t, mateKey: 'de' + key + 'B' },
              { x: t, y: d - t, width: w - 2 * t, height: t, mateKey: 'de' + key + 'F' },
            ]
              .filter((region) => region.width > 0 && region.height > 0)
              .map((region) => ({
                ...region,
                face: 'inside',
                mateFace: 'bottom edge',
                label: 'Drawer wall contact',
              }));
            if (drawerBottom.ops.some((op) => op.kind === 'Edited face')) delete drawerBottom.glueRegions;
          }
          const runnerPosts = internalDrawers
            ? mounting.map((post) => [post, 'inside'])
            : [
                [c === 0 ? sides[0] : dividerAt(c), 'inside'],
                [c === col - 1 ? sides[1] : dividerAt(c + 1), c === col - 1 ? 'inside' : 'outside'],
              ];
          for (const [side, [post, face]] of runnerPosts.entries()) {
            const external = sides.includes(post);
            for (const setback of [37, Math.min(261, bd - 32)])
              drill(
                post,
                drawerFaceZ - (external ? sideStart : backStart + backT) - setback,
                y + 25 - (external ? leg : leg + t),
                3,
                Math.min(12, t - 2),
                'Runner pilot',
                face,
                'ds' + c + '-' + n + (side === 0 ? 'L' : 'R'),
              );
          }
          addHardware('RUN-' + m.runner + '-' + bd, m.runner + ' runners, ' + bd + ' mm (pair)', 1);
          if (!internalDrawers)
            fitHandle(drawerFront, drawerX + g / 2 - overlay, y + g / 2, drawerFaceZ, slide);
        }
        if (m.innerDrawer) {
          addHardware('INNER-' + Math.floor(cell), 'Purchased inner drawer kit', 1);
          if (unit < 230) addWarn('Confirm inner drawer clearance inside upper box');
        }
      }
    }
    if (m.doorsDeferred && internalDrawers && m.doors > 0 && anyDrawers) {
      for (const side of sides.filter(Boolean))
        side.ops.push({
          kind: 'Future doors',
          note: 'Keep the drawer mounting panels set back from the front. Check that the chosen hinge and overlay allow the tray to extend with the door open.',
        });
    }
    if ((storagePantry || m.type === 'drawerPantry') && m.drawers > 0)
      addWarn('Secure this cabinet to the wall and verify slide travel and load rating before use');
    if (m.pullout) addHardware('PULL-OUT', 'Pull-out pantry insert', 1);
  }
  const insert = m.inset ? t : 0;
  const blind = m.type === 'blindBase';
  const count = m.doorsDeferred ? 0 : clamp(Math.floor(m.doors), 0, blind ? 1 : 8);
  // The fixed panel is on the side opposite the access-door hinge.
  const blindWidth = blind ? clamp(Number(m.blindWidth) || 620, t, boxW - 2 * insert - 3 * g - t) : 0;
  if (blind) {
    if (blindWidth !== m.blindWidth || boxW - blindWidth < 300)
      addWarn('Verify access-door width and clearance at the inside corner');
    if (m.drawers > 0) addWarn('A blind corner needs a clear access opening for the return cabinet');
    const start = m.hand === 'right' ? left + insert + g : W - right - insert - blindWidth;
    const cover = board(
      'blind-cover',
      'Fixed blind corner front',
      'xy',
      start,
      leg + insert + g,
      m.inset ? D - t : D,
      blindWidth - g,
      boxH - 2 * (g + insert),
      t,
      { ...front },
    );
    cover?.ops.push({
      kind: 'Inside corner',
      note: 'Fit the fixed blank across the blind section. Confirm return cabinet and handle clearance before fixing.',
    });
  }
  const frontRange = boxW - insert * 2 - blindWidth,
    frontW = (frontRange - (count + 1) * g) / Math.max(1, count);
  if (!['Oven', 'Refrigerator'].includes(m.appliance))
    for (let n = 0; n < count; n++) {
      const x = left + insert + g + (blind && m.hand === 'right' ? blindWidth : 0) + n * (frontW + g),
        y = leg + insert + g + (m.handle === 'gola' && m.golaPosition === 'bottom' ? 30 : 0),
        h = boxH - 2 * (g + insert) - (m.handle === 'gola' ? 30 : 0),
        z = m.inset ? D - t : D;
      const hingeRight = count === 1 ? m.hand === 'right' : n % 2 === 1;
      const motion = {
        hinge: hingeRight ? x + frontW : x,
        z,
        sign: hingeRight ? -1 : 1,
        ...(internalDrawers ? { angle: 105 } : {}),
      };
      const p = board('door' + n, 'Door ' + (n + 1), 'xy', x, y, z, frontW, h, t, { ...front, motion });
      if (!p) continue;
      if ((m.doorStyle ?? m.pantryFrontStyle) === 'shaker') {
        const slab = solids.find((s) => s.panelId === p.id);
        const doorWidth = slab.w,
          doorHeight = slab.h;
        const requestedBorder = Number(m.doorBorder) || 54;
        const requestedRecess = Number(m.doorRecess) || 4;
        const border = clamp(requestedBorder, 1, Math.min(p.width, p.height) / 3);
        const recess = clamp(requestedRecess, 0.5, p.thickness / 3);
        if (border !== requestedBorder || recess !== requestedRecess)
          addWarn(p.label + ' uses a smaller Shaker border or recess to fit the door blank');
        p.recessedFace = {
          border,
          depth: recess,
          width: cleanMm(p.width - 2 * border),
          height: cleanMm(p.height - 2 * border),
        };

        slab.d -= recess;
        for (const [ox, oy, w, height] of [
          [0, 0, border, doorHeight],
          [doorWidth - border, 0, border, doorHeight],
          [border, 0, doorWidth - 2 * border, border],
          [border, doorHeight - border, doorWidth - 2 * border, border],
        ])
          solid('Shaker border', x + ox, y + oy, z + t - recess, w, height, recess, m.frontColor, {
            kind: 'front',
            motion,
            panelId: p.id,
            decorative: true,
          });
        p.ops.push({
          kind: 'Recessed front',
          note:
            'Shaker recess ' +
            p.recessedFace.width +
            ' × ' +
            p.recessedFace.height +
            ' mm, ' +
            recess +
            ' mm deep, with a ' +
            border +
            ' mm border. Confirm door construction and hinge cup clearance.',
        });
      }
      if (storagePantry && rackCount && frontW > 190) {
        const rackX = x + (hingeRight ? 45 : 75),
          rackWidth = frontW - 120;
        const rackT = Math.min(12.7, t);
        const rackRun = h - drawerZone - 150;
        if (rackRun < rackCount * 70) addWarn('Door racks need more height above the drawer zone');
        else
          for (let row = 0; row < rackCount; row++) {
            const key = 'rack-' + n + '-' + row + '-';
            const defaults = {
              elevation: y + drawerZone + 42 + (row * rackRun) / rackCount,
              depth: rackDepth,
            };
            const { elevation: ry, depth } = parseStorage(key + 'base', defaults);
            const rz = z - depth;
            const opts = {
              kind: 'rack',
              motion,
              material: m.material,
              color: m.frontColor,
              edges: [false, false, false, false],
            };
            const rack = board(
              key + 'base',
              'Door rack ' + (row + 1),
              'xz',
              rackX,
              ry,
              rz,
              rackWidth,
              rackT,
              depth,
              opts,
            );
            describeStorage(rack, 'Racks · door ' + (n + 1), defaults, {
              y: ry,
              height: rackT + 32,
              min: y + drawerZone,
              max: y + h,
            });
            board(
              key + 'lip',
              'Door rack retaining rail',
              'xy',
              rackX,
              ry + rackT,
              rz,
              rackWidth,
              32,
              rackT,
              opts,
            );
            for (const [suffix, rx] of [
              ['left', rackX],
              ['right', rackX + rackWidth - rackT],
            ])
              board(
                key + suffix,
                'Door rack end',
                'zy',
                rx,
                ry + rackT,
                rz + rackT,
                rackT,
                32,
                depth - rackT,
                opts,
              );
          }
        p.ops.push({
          kind: 'Door storage',
          note: 'Check rack-to-shelf and hinge clearance. Select hinges rated for the loaded door and confirm rack fasteners.',
        });
      }
      if (storagePantry && rackCount && frontW <= 190) addWarn('Door is too narrow for the selected racks');
      const nh = h > 1900 ? 4 : h > 1000 ? 3 : 2;
      if (!emptyBay) {
        for (let i = 0; i < nh; i++) {
          const cy = Math.min(85, h / 4) + (i * (h - 2 * Math.min(85, h / 4))) / (nh - 1);
          const side = count <= 2 ? sides[hingeRight ? 1 : 0] : null;
          drill(
            p,
            hingeRight ? p.width - 22 : 22,
            cy,
            35,
            Math.min(12, t - 2),
            'Concealed hinge cup',
            'inside',
            side?.key,
          );
          // A pair of leaves hangs on the outside posts. Wider patterns need internal hinge posts.
          if (count <= 2) {
            for (const dy of [-16, 16])
              drill(
                side,
                D - sideStart - 37,
                cy + y - leg + dy,
                5,
                Math.min(12, t - 2),
                'Hinge plate',
                'inside',
                p.key,
              );
          } else if (i === 0) addWarn('Add hinge posts and verify mounting for more than two door leaves');
        }
        addHardware('HINGE-' + m.hinge, m.hinge + ' hinge and plate', nh);
      }
      fitHandle(p, x, y, z, motion, hingeRight);
    }
  function purchased(key, name, category, w, h, thickness, mat, extras = {}) {
    bought.push({
      id: m.id + ':' + key,
      moduleId: m.id,
      name,
      category,
      width: w,
      height: h,
      thickness,
      material: mat,
      qty: 1,
      ...extras,
    });
  }
  if (m.appliance !== 'None') {
    const minDepth =
      { Refrigerator: 580, Dishwasher: 550, Oven: 550, Hood: 280, Hob: 480, Sink: 400 }[m.appliance] ?? 300;
    if (D < minDepth) addWarn(m.appliance + ' opening is shallower than the preset allowance');
    purchased('appliance', m.appliance, 'Appliance', boxW, boxH, D, m.appliance);
    if (openAppliance || m.appliance === 'Hood') {
      const ah =
        m.appliance === 'Hood' ? 100 : m.appliance === 'Oven' ? Math.min(595, boxH - t * 2) : boxH - t * 2;
      solid(
        m.appliance,
        left + (emptyBay ? 0 : t),
        leg + t,
        D - 100,
        boxW - (emptyBay ? 0 : 2 * t),
        ah,
        96,
        '#59616a',
        { kind: 'appliance' },
      );
    }
  }
  if (m.worktop !== 'none') {
    const stone = m.worktop === 'stone',
      color = stone ? '#bbb6aa' : '#d7ccb5',
      h = Math.max(8, m.topThickness),
      dep = D + m.overhang;
    if (stone) {
      purchased('top', 'Stone worktop', 'Stone', W, dep, h, 'Stone');
      solid('Stone top', 0, H, 0, W, h, dep, color, { kind: 'top' });
    } else
      board('wt', 'Worktop', 'xz', 0, H, 0, W, h, dep, {
        material: 'Laminate worktop',
        color,
        kind: 'top',
        edges: [true, false, false, false],
      });
    if (m.splash > 0) {
      solid('Splashback', 0, H + h, 0, W, m.splash, 15, color, { kind: 'top' });
      purchased('splash', 'Splashback', 'Splashback', W, m.splash, 15, stone ? 'Stone' : 'Laminate');
    }
    if (['Sink', 'Hob'].includes(m.appliance)) {
      const cutoutLength = exactCuts ? cleanMm : Math.round;
      const cut = m.cutout ?? {
        x: cutoutLength(W * 0.15),
        z: cutoutLength(dep * 0.15),
        width: cutoutLength(W * 0.7),
        depth: cutoutLength(dep * 0.67),
      };
      const panel = panels.find((p) => p.key === 'wt') ?? bought.find((p) => p.id === m.id + ':top');
      if (panel) {
        panel.cutout = cut;
        panel.ops ??= [];
        panel.ops.push({
          kind: 'Cutout',
          note:
            'From rear left: ' +
            cut.x +
            ', ' +
            cut.z +
            ' mm; opening ' +
            cut.width +
            ' × ' +
            cut.depth +
            ' mm. Verify appliance template.',
        });
      }
      solid(m.appliance, cut.x, H + h, cut.z, cut.width, 3, cut.depth, '#505553', { kind: 'appliance' });
      if (
        cut.x < 0 ||
        cut.z < 0 ||
        cut.x + cut.width > W + fitEpsilon ||
        cut.z + cut.depth > dep + fitEpsilon
      )
        addWarn('Appliance cutout extends outside the worktop');
    }
    if (m.type === 'island' && stone)
      for (const [key, x] of [
        ['left', 0],
        ['right', W - h],
      ]) {
        purchased('fall-' + key, 'Waterfall ' + key, 'Stone', H, dep, h, 'Stone');
        solid('Waterfall ' + key, x, 0, 0, h, H, dep, color, { kind: 'top' });
      }
  }
  for (const [side, active, x] of [
    ['Left', m.endLeft, 0],
    ['Right', m.endRight, W - t],
  ])
    if (active) board('end' + side, side + ' end panel', 'zy', x, 0, 0, t, H, D + t, front);
  for (const [side, w, x] of [
    ['Left', m.fillLeft, 0],
    ['Right', m.fillRight, W - m.fillRight],
  ])
    if (w > 0) board('fill' + side, side + ' filler', 'xy', x, leg, D, w, boxH, t, front);
  if ((m.fillLeft && m.endLeft) || (m.fillRight && m.endRight))
    addWarn('Filler and end panel occupy the same side');
  if (leg > 0 && !emptyBay) {
    const pairs = m.legMode === 'four' ? 2 : Math.max(2, Math.ceil((boxW - 80) / 550) + 1);
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < pairs; i++)
        hw('Foot', left + 35 + (i * (boxW - 95)) / (pairs - 1), 0, row ? D - 85 : 35, 24, leg, 24);
    addHardware('LEG-' + leg, 'Adjustable foot ' + leg + ' mm', pairs * 2);
  } else if (m.y > 100 && !emptyBay) addHardware('HANGER', 'Wall hanger', 2);
  if (m.plinth && leg > 0) {
    board('pl', 'Plinth', 'xy', left, 0, D - 65, boxW, leg, t, { kind: 'plinth' });
    addHardware('PL-CLIP', 'Plinth clip', 2);
  }
  if (m.pelmet > 0 && m.type !== 'hood' && m.appliance !== 'Hood')
    board('pel', 'Pelmet', 'xy', left, -m.pelmet, D - 40, boxW, m.pelmet, t, { ...front, kind: 'pelmet' });
  if (m.light) {
    addHardware('LED-KIT', 'LED strip and connection kit', 1);
    solid('LED channel', left + t, leg - 2, D - 55, Math.max(10, inside), 3, 12, '#fff0aa', {
      kind: 'light',
    });
  }
  if (m.topBox > 0) {
    for (const [k, x] of [
      ['L', left],
      ['R', W - right - t],
    ])
      board('upper' + k, 'Top box side ' + k, 'zy', x, H, 0, t, m.topBox, D);
    board('uppercap', 'Top box cap', 'xz', left + t, H + m.topBox - t, 0, inside, t, D);
  }
  if (m.handle === 'gola' && (!m.doorsDeferred || (m.drawers > 0 && !internalDrawers))) {
    const code = m.type === 'larder' ? 'V' : m.drawers > 1 ? 'C' : 'L';
    addHardware('GOLA-' + code, 'Gola ' + code + ' rail, ' + boxW + ' mm', 1);
    addHardware('GOLA-BR', 'Profile bracket', 2);
    const lowerGola = m.golaPosition === 'bottom';
    solid('Recessed Gola profile', left, lowerGola ? leg : leg + boxH - 30, D - 13, boxW, 30, 12, '#555b55', {
      kind: 'hardware',
    });

    for (const p of sides.filter(Boolean)) {
      p.notch = { width: 22, height: 46 };
      p.notches = [
        lowerGola ? { bottom: 0, top: 46, depth: 22 } : { bottom: p.height - 46, top: p.height, depth: 22 },
      ];
      if (code === 'C') {
        const drawerCount = Math.max(1, Math.floor(m.drawers));
        const step = (boxH - 2 * t) / drawerCount;
        for (let i = 1; i < drawerCount; i++) {
          const centre = t + i * step;
          const length = machiningLength(p);
          p.notches.push({ bottom: length(centre - 22), top: length(centre + 22), depth: 22 });
        }
        addHardware('GOLA-C', 'Intermediate profile, ' + boxW + ' mm', Math.max(0, drawerCount - 2));
      }
      p.ops.push({
        kind: 'Profile notch',
        note:
          p.notches
            .map((n) => 'Front edge ' + n.bottom + '–' + n.top + ' mm from bottom, ' + n.depth + ' mm deep')
            .join('; ') + '. Check profile section before cutting.',
      });
    }
  }
  if (m.niche && m.niche.hl !== m.niche.hr) {
    const fill = Math.abs(m.niche.hl - m.niche.hr);
    if (fill > 0) {
      const filler = board('head-scribe', 'Top scribe blank', 'xy', 0, H, D, W, fill, t, front);
      filler?.ops.push({
        kind: 'Scribe',
        note: 'Scribe on site to left ' + m.niche.hl + ' / right ' + m.niche.hr + ' mm.',
      });
    }
  }
  if (m.doors && anyDrawers && !internalDrawers)
    addWarn(
      m.doorsDeferred
        ? 'Future doors will cover the drawers. Enable drawers behind doors to reserve clearance.'
        : 'Door leaves cover the drawer fronts. Verify access or remove a front set.',
    );
  for (const [i, part] of storageChecks.entries()) {
    if (part.y < part.min - fitEpsilon || part.y + part.height > part.max + fitEpsilon)
      addWarn(part.name + ' extends outside its storage zone');
    if (
      storageChecks
        .slice(0, i)
        .some(
          (other) => other.group === part.group && rangesOverlap(other.y, other.height, part.y, part.height),
        )
    )
      addWarn(part.name + ' overlaps another item in ' + part.group.toLowerCase());
  }
  return { m, panels, solids, hardware, bought, warnings };
}
export function buildProject(project = {}) {
  const room = { ...defaultRoom(), ...project.room };
  const modules = (Array.isArray(project.modules) ? project.modules : []).map(buildModule);
  combineRuns(modules, room);
  const warnings = modules.flatMap((v) => v.warnings);
  modules.forEach(({ m }, i) => {
    const a = footprint(m);
    const occupiedHeight = m.height + m.topBox + (m.worktop === 'none' ? 0 : m.topThickness);
    if (
      a.x < -fitEpsilon ||
      a.z < -fitEpsilon ||
      a.x + a.width > room.width + fitEpsilon ||
      a.z + a.depth > room.depth + fitEpsilon ||
      m.y + occupiedHeight > room.height + fitEpsilon
    )
      warnings.push({ moduleId: m.id, text: m.name + ' · Extends beyond room envelope' });
    const frontHits = new Set(),
      points = [];
    for (const s of modules[i].solids) {
      if (!['front', 'rack'].includes(s.kind) || !s.motion || s.decorative) continue;
      if (s.motion.slide) {
        const travel = s.motion.travel;
        if (!travel) continue;
        for (const fraction of [0.25, 0.5, 0.75, 1])
          for (const x of [s.x, s.x + s.w, s.x + s.w / 2])
            points.push(worldPoint(m, [x, s.y + s.h / 2, s.z + s.d + fraction * travel]));
      } else {
        const pivot = s.motion.hinge;
        for (const fraction of [0.25, 0.5, 0.75, 1]) {
          const ang = fraction * Math.PI * ((s.motion.angle ?? 86.4) / 180) * s.motion.sign;
          const tip = (s.motion.sign === 1 ? s.x + s.w : s.x) - pivot;
          points.push(
            worldPoint(m, [pivot + tip * Math.cos(ang), s.y + s.h / 2, s.motion.z + tip * Math.sin(ang)]),
          );
        }
      }
    }
    for (const [x, y, z] of points) {
      if (x < 0 || x > room.width || z < 0 || z > room.depth) frontHits.add('a room wall');
      for (const { m: b } of modules) {
        if (b.id === m.id) continue;
        const f = footprint(b);
        if (x > f.x && x < f.x + f.width && z > f.z && z < f.z + f.depth && y > b.y && y < b.y + b.height)
          frontHits.add(b.name);
      }
    }
    for (const target of frontHits)
      warnings.push({ moduleId: m.id, text: m.name + ' · Opening front may strike ' + target });
    for (const f of room.features ?? []) {
      const wall = f.wall ?? 'back';
      const along = wall === 'front' || wall === 'back';
      if (f.kind === 'Door' || f.kind === 'Window') {
        if (!rangesOverlap(m.y, occupiedHeight, f.sill ?? 0, f.height)) continue;
        const low = along ? a.x : a.z;
        const length = along ? a.width : a.depth;
        if (!rangesOverlap(low, length, f.at, f.width)) continue;
        const cross = along ? a.z : a.x;
        const crossSize = along ? a.depth : a.width;
        const reverse = wall === 'front' || wall === 'right';
        const distance = reverse ? (along ? room.depth : room.width) - cross - crossSize : cross;
        if (distance <= fitEpsilon && distance + crossSize > fitEpsilon) {
          warnings.push({ moduleId: m.id, text: m.name + ' · Blocks room ' + f.kind.toLowerCase() });
        } else if (f.kind === 'Door' && distance > 0) {
          // Room doors have no hinge setting. Check a 90° inward swing from either jamb.
          const fromStart = Math.max(0, low - f.at);
          const fromEnd = Math.max(0, f.at + f.width - low - length);
          const fromJamb = Math.min(fromStart, fromEnd);
          if (Math.hypot(distance, fromJamb) < f.width - fitEpsilon)
            warnings.push({ moduleId: m.id, text: m.name + ' · May obstruct room door swing' });
        }
        continue;
      }
      if (f.kind !== 'Column') continue;
      const dist = f.depth ?? 300;
      const fx = along ? f.at : wall === 'left' ? 0 : room.width - dist,
        fz = along ? (wall === 'back' ? 0 : room.depth - dist) : f.at;
      if (
        rangesOverlap(a.x, a.width, fx, along ? f.width : dist) &&
        rangesOverlap(a.z, a.depth, fz, along ? dist : f.width) &&
        rangesOverlap(m.y, m.height, f.sill, f.height)
      )
        warnings.push({ moduleId: m.id, text: m.name + ' · Conflicts with room column' });
    }
    for (const { m: b } of modules.slice(0, i)) {
      const f = footprint(b);
      if (
        rangesOverlap(a.x, a.width, f.x, f.width) &&
        rangesOverlap(a.z, a.depth, f.z, f.depth) &&
        rangesOverlap(m.y, m.height, b.y, b.height)
      )
        warnings.push({ moduleId: m.id, text: m.name + ' overlaps ' + b.name });
    }
  });
  const parts = modules.flatMap((x) => x.panels),
    hardware = modules.flatMap((x) => x.hardware),
    bought = modules.flatMap((x) => x.bought);
  const boards = {};
  for (const p of parts) {
    const key = p.material;
    const cur = Object.hasOwn(boards, key) ? boards[key] : { material: key, area: 0, banding: 0, qty: 0 };
    cur.area += (p.width * p.height) / 1e6;
    cur.qty += 1;
    cur.banding += p.edges.reduce((n, b, i) => n + (b ? (i % 2 ? p.height : p.width) / 1000 : 0), 0);
    Object.defineProperty(boards, key, { value: cur, enumerable: true, configurable: true });
  }
  return { modules, parts, hardware, bought, boards: Object.values(boards), warnings, room };
}

// Face drawings retain their shop datum. The optimizer uses sheet width as its
// grain axis; rotate the edge order with any quarter-turned face.
export function toCutParts(data) {
  return data.parts.map((p) => {
    const cross = p.grain === 'height';
    const [top, right, bottom, left] = p.edges;
    return {
      id: p.id,
      moduleId: p.moduleId,
      name: p.name,
      width: cross ? p.height : p.width,
      height: cross ? p.width : p.height,
      qty: p.qty,
      rotate: p.rotate,
      edges: cross ? [left, top, right, bottom] : [...p.edges],
      material: p.material,
      thickness: p.thickness,
      band: p.band,
      ...(p.moduleIds ? { moduleIds: [...p.moduleIds] } : {}),
      ...(p.paint ? { paint: { ...p.paint } } : {}),
    };
  });
}
