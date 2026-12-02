import { fitEpsilon, sameLength } from './measurement.js';

// Dimensions and lengths are millimetres. Waste is percent of gross sheet area.
export const defaultSettings = {
  width: 2440,
  height: 1220,
  kerf: 3.2,
  margin: 10,
  strategy: 'optimal',
  material: 'Birch plywood',
  useStock: false,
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
  return [
    {
      free: [drop(x + w + k, y, right - k, rect.height), drop(x, y + h + k, w, below - k)],
      cut: (right > 0 ? rect.height : 0) + (below > 0 ? w : 0),
    },
    {
      free: [drop(x, y + h + k, rect.width, below - k), drop(x + w + k, y, right - k, h)],
      cut: (below > 0 ? rect.width : 0) + (right > 0 ? h : 0),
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
function bestSlot(sheet, p, s) {
  let best;
  const rotations = [[p.width, p.height, false]];
  if (p.rotate && p.width !== p.height) rotations.push([p.height, p.width, true]);
  for (const [idx, rect] of sheet.free.entries())
    for (const [w, h, rotated] of rotations) {
      if (w - rect.width > fitEpsilon || h - rect.height > fitEpsilon) continue;
      for (const split of alternatives(rect, w, h, s.kerf)) {
        const waste = area(rect) - w * h;
        const shape = splitScore(split.free, s.strategy);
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
    stockName: stock?.name,
    placements: [],
    free: [{ x: s.margin, y: s.margin, width: width - 2 * s.margin, height: height - 2 * s.margin }],
    cutLength: 0,
  };
}
function pack(parts, s, available, order) {
  const sheets = [],
    unplaced = [],
    used = new Map();
  for (const part of [...parts].sort(order)) {
    let choice, target;
    for (const sh of sheets) {
      if (sh.material !== part.material || !sameLength(sh.thickness, part.thickness)) continue;
      const candidate = bestSlot(sh, part, s);
      if (candidate && (!choice || candidate.waste < choice.waste)) {
        choice = candidate;
        target = sh;
      }
    }
    if (!choice) {
      const options = s.useStock
        ? available.filter(
            (r) =>
              r.material === part.material &&
              (!part.thickness || sameLength(r.thickness, part.thickness)) &&
              (used.get(r.id) || 0) < r.qty,
          )
        : [null];
      for (const stock of options) {
        const sh = baseSheet(part.material, part.thickness, s, stock),
          candidate = bestSlot(sh, part, s);
        if (candidate) {
          target = sh;
          choice = candidate;
          if (stock) used.set(stock.id, (used.get(stock.id) || 0) + 1);
          break;
        }
      }
      if (!choice) {
        unplaced.push(part);
        continue;
      }
      sheets.push(target);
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
      parts.length + qty > 1000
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
        ['sheet', 'offcut'].includes(r.kind) && positive(r.width) && positive(r.height) && positive(r.qty),
    )
    .sort((a, b) => (a.kind === 'offcut' ? 0 : 1) - (b.kind === 'offcut' ? 0 : 1) || area(a) - area(b));
  const compareScore = (a, b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  };
  let best, score;
  for (const order of [
    byArea,
    (a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height) || byArea(a, b),
    (a, b) => Math.min(b.width, b.height) - Math.min(a.width, a.height) || byArea(a, b),
  ]) {
    const trial = pack(parts, s, available, order);
    const sizes = [
      trial.unplaced.length,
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
