import { fitEpsilon, sameLength } from './measurement.js';

export const maxPlanPieces = 1000;

// Dimensions and lengths are millimetres. Waste is percent of gross sheet area.
export const defaultSettings = {
  width: 2440,
  height: 1220,
  kerf: 3.2,
  margin: 10,
  strategy: 'optimal',
  material: 'Birch plywood',
  useStock: false,
  reuseOffcuts: true,
};
const positive = (n) => Number.isFinite(Number(n)) && Number(n) > 0;
const byArea = (a, b) => b.width * b.height - a.width * a.height;
const area = (r) => r.width * r.height;
const total = (rows, fn) => rows.reduce((sum, r) => sum + fn(r), 0);
const bounded = (v, def, min, max) => (Number.isFinite(+v) ? Math.max(min, Math.min(max, +v)) : def);

// Exact inch fractions converted to mm can leave a binary floating-point residue after a split.
const remainder = (length) => (length <= fitEpsilon ? 0 : length);
function alternatives(rect, w, h, k) {
  const right = remainder(rect.width - w),
    below = remainder(rect.height - h);
  // Split the remaining rectangle with two sequential, full guillotine cuts.
  const drop = (x, y, width, height) => ({ x, y, width: remainder(width), height: remainder(height) });
  const { x, y } = rect;
  const vertical = { axis: 'X', at: x + w, from: y, to: y + rect.height };
  const horizontal = { axis: 'Y', at: y + h, from: x, to: x + rect.width };
  return [
    {
      free: [drop(x + w + k, y, right - k, rect.height), drop(x, y + h + k, w, below - k)],
      cut: (right > 0 ? rect.height : 0) + (below > 0 ? w : 0),
      passes: [right > 0 ? vertical : null, below > 0 ? { ...horizontal, to: x + w } : null].filter(Boolean),
    },
    {
      free: [drop(x, y + h + k, rect.width, below - k), drop(x + w + k, y, right - k, h)],
      cut: (below > 0 ? rect.width : 0) + (right > 0 ? h : 0),
      passes: [below > 0 ? horizontal : null, right > 0 ? { ...vertical, to: y + h } : null].filter(Boolean),
    },
  ];
}
function splitScore(free, strategy) {
  return Math.max(
    0,
    ...free.map((r) => {
      if (strategy === 'square') return Math.min(r.width, r.height) ** 2;
      if (strategy === 'long') return Math.max(r.width, r.height) * Math.sqrt(area(r));
      return area(r);
    }),
  );
}
function bestSlot(sheet, p, s, splitBy) {
  let best;
  const rotations = [[p.width, p.height, false]];
  if (p.rotate && p.width !== p.height) rotations.push([p.height, p.width, true]);
  for (const [idx, rect] of sheet.free.entries())
    for (const [w, h, rotated] of rotations) {
      if (w - rect.width > fitEpsilon || h - rect.height > fitEpsilon) continue;
      for (const split of alternatives(rect, w, h, s.kerf)) {
        const waste = area(rect) - w * h;
        const shape = splitBy ? splitBy(split, s.strategy) : splitScore(split.free, s.strategy);
        if (!best || waste < best.waste || (waste === best.waste && shape > best.shape)) {
          best = { waste, shape, idx, rect, w, h, rotated, split };
        }
      }
    }
  return best;
}
function baseSheet(material, thickness, s, stock) {
  const width = stock ? +stock.width : s.width,
    height = stock ? +stock.height : s.height;
  return {
    material,
    thickness,
    width,
    height,
    stockId: stock?.id,
    stockKind: stock?.kind,
    stockName: stock?.name,
    placements: [],
    passes: [],
    free: [{ x: s.margin, y: s.margin, width: width - 2 * s.margin, height: height - 2 * s.margin }],
    cutLength: 0,
  };
}
function pack(parts, s, available, order, splitBy, preferOffcuts = false) {
  const sheets = [],
    unplaced = [],
    used = new Map();
  for (const part of [...parts].sort(order)) {
    let choice, target;
    for (const sh of sheets) {
      if (sh.material !== part.material || !sameLength(sh.thickness, part.thickness)) continue;
      const candidate = bestSlot(sh, part, s, splitBy);
      if (candidate && (!choice || candidate.waste < choice.waste)) {
        choice = candidate;
        target = sh;
      }
    }
    if (!choice || (preferOffcuts && (!target.stockId || target.stockKind !== 'offcut'))) {
      const stockOptions = available.filter(
        (r) =>
          (r.kind === 'offcut' || s.useStock || s.useOwnedSheets) &&
          (!choice || r.kind === 'offcut' || (s.useOwnedSheets && !target.stockId)) &&
          r.material === part.material &&
          (!part.thickness || sameLength(r.thickness, part.thickness)) &&
          (used.get(r.id) || 0) < r.qty,
      );
      if (!s.useStock && !choice) stockOptions.push(null);
      for (const stock of stockOptions) {
        const sh = baseSheet(part.material, part.thickness, s, stock),
          candidate = bestSlot(sh, part, s, splitBy);
        if (!candidate) continue;
        target = sh;
        choice = candidate;
        if (stock) used.set(stock.id, (used.get(stock.id) || 0) + 1);
        sheets.push(sh);
        break;
      }
    }
    if (!choice) {
      unplaced.push(part);
      continue;
    }
    const { idx, rect, w, h, rotated, split } = choice;
    target.placements.push({
      ...part,
      x: rect.x,
      y: rect.y,
      width: w,
      height: h,
      rotated,
      edges: rotated ? [part.edges[3], ...part.edges.slice(0, 3)] : part.edges,
    });
    target.free.splice(idx, 1, ...split.free.filter((r) => r.width > 0 && r.height > 0));
    target.cutLength += split.cut;
    target.passes.push(...split.passes.map((pass) => ({ ...pass, partId: part.id, copy: part.copy })));
  }
  for (const sh of sheets) {
    sh.offcuts = sh.free;
    delete sh.free;
  }
  return { sheets, unplaced };
}

export function optimize(rows = [], settings = {}, stock = []) {
  const s = { ...defaultSettings, ...settings };
  s.width = bounded(s.width, 2440, 1, 100000);
  s.height = bounded(s.height, 1220, 1, 100000);
  s.margin = bounded(s.margin, 10, 0, 1000);
  s.kerf = bounded(s.kerf, 3.2, 0, 100);
  const parts = [],
    invalid = [];
  for (const row of rows) {
    const qty = Number(row.qty ?? 1);
    if (
      !positive(row.width) ||
      !positive(row.height) ||
      !Number.isInteger(qty) ||
      qty < 1 ||
      qty > 500 ||
      parts.length + qty > maxPlanPieces
    ) {
      invalid.push({ ...row, reason: 'Check dimensions and quantity (500 per row, 1,000 pieces per plan).' });
      continue;
    }
    for (let i = 0; i < qty; i++)
      parts.push({
        ...row,
        width: +row.width,
        height: +row.height,
        qty: 1,
        copy: i,
        edges: Array.from({ length: 4 }, (_, j) => !!row.edges?.[j]),
        material: row.material || s.material,
        thickness: positive(row.thickness) ? +row.thickness : 0,
        rotate: row.rotate !== false,
      });
  }
  const available = stock
    .filter(
      (r) =>
        (r.kind === 'sheet'
          ? s.useStock || s.useOwnedSheets
          : r.kind === 'offcut' && (s.useStock || s.reuseOffcuts)) &&
        positive(r.width) &&
        positive(r.height) &&
        positive(r.qty),
    )
    .sort((a, b) => (a.kind === 'offcut' ? 0 : 1) - (b.kind === 'offcut' ? 0 : 1) || area(a) - area(b));
  const compareScore = (a, b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  };
  let best, score;
  const orders = [
    byArea,
    (a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height) || byArea(a, b),
    (a, b) => Math.min(b.width, b.height) - Math.min(a.width, a.height) || byArea(a, b),
    (a, b) => b.width - a.width || b.height - a.height,
    (a, b) => b.height - a.height || b.width - a.width,
  ];
  const attempts = orders.map((order) => ({ order }));
  if (parts.length <= 300 && s.strategy === 'optimal') {
    for (const order of orders.slice(0, 3)) {
      attempts.push({ order, splitBy: (split) => -split.cut });
      attempts.push({ order, splitBy: (split) => splitScore(split.free, 'square') });
    }
  }
  if (available.some((row) => row.kind === 'offcut' || s.useOwnedSheets))
    for (const order of orders.slice(0, 3)) attempts.push({ order, preferOffcuts: true });
  for (const { order, splitBy, preferOffcuts } of attempts) {
    const trial = pack(parts, s, available, order, splitBy, preferOffcuts);
    const sizes = [
      trial.unplaced.length,
      ...(s.useOwnedSheets ? [trial.sheets.filter((sh) => !sh.stockId).length] : []),
      trial.sheets.filter((sh) => sh.stockKind !== 'offcut').length,
      trial.sheets.length,
      total(trial.sheets, area),
      -total(trial.sheets, (sh) => splitScore(sh.offcuts, s.strategy)),
      total(trial.sheets, (sh) => sh.cutLength),
    ];
    if (!best || compareScore(sizes, score) < 0) {
      best = trial;
      score = sizes;
    }
  }
  const { sheets, unplaced } = best;
  const gross = total(sheets, area),
    net = total(sheets, (sh) => total(sh.placements, area));
  const edgeLength = total(sheets, (sh) =>
    total(sh.placements, (p) => p.edges.reduce((n, e, i) => n + (e ? (i % 2 ? p.height : p.width) : 0), 0)),
  );
  return {
    sheets,
    fullSheets: sheets.filter((sh) => sh.stockKind !== 'offcut').length,
    offcutsUsed: sheets.filter((sh) => sh.stockKind === 'offcut').length,
    newSheets: sheets.filter((sh) => !sh.stockId).length,
    unplaced,
    invalid,
    cutLength: total(sheets, (sh) => sh.cutLength),
    edgeLength,
    totalArea: gross,
    usedArea: net,
    waste: gross ? (1 - net / gross) * 100 : 0,
    utilization: gross ? (net / gross) * 100 : 0,
    placed: total(sheets, (sh) => sh.placements.length),
    count: parts.length,
  };
}
