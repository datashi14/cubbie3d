import { cleanMm, fitEpsilon, rangesOverlap } from '../measurement.js';
// Adjacent cabinet profiles share a stock blank only when the physical faces,
// material, machining and room orientation match. Signed coordinates increase
// along the cabinet's local X axis at every quarter turn.
function axes(m) {
  const a = ((m.angle % 360) + 360) % 360;
  if (a === 90) return { origin: m.z, cross: m.x + m.depth, angle: a };
  if (a === 180) return { origin: -m.x - m.width, cross: m.z + m.depth, angle: a };
  if (a === 270) return { origin: -m.z - m.depth, cross: m.x, angle: a };
  return { origin: m.x, cross: m.z, angle: 0 };
}
const profiles = [
  { key: 'wt', name: 'Worktop', setting: 'worktopBlank' },
  { key: 'pl', name: 'Plinth', setting: 'plinthBlank' },
  { key: 'pel', name: 'Pelmet', setting: 'pelmetBlank' },
  { key: 'stone', name: 'Stone worktop', setting: 'stoneBlank' },
];
function obstruction(m, r) {
  const along = m.angle % 180 === 0,
    w = along ? m.width : m.depth,
    d = along ? m.depth : m.width;
  return (r.features ?? []).some((f) => {
    if (f.kind !== 'Column' || !rangesOverlap(f.sill, f.height, m.y, m.height + m.topThickness)) return false;
    const depth = Number(f.depth) || 300,
      h = ['back', 'front'].includes(f.wall),
      x = h ? f.at : f.wall === 'left' ? 0 : r.width - depth,
      z = h ? (f.wall === 'back' ? 0 : r.depth - depth) : f.at;
    return rangesOverlap(m.x, w, x, h ? f.width : depth) && rangesOverlap(m.z, d, z, h ? depth : f.width);
  });
}
function segments(run, limit) {
  const end = run.at(-1).end,
    joins = run.map((v) => v.end);
  const slots = run
    .filter((v) => v.item.cutout)
    .map((v) => ({ lo: v.start + v.item.cutout.x, hi: v.start + v.item.cutout.x + v.item.cutout.width }));
  const result = [];
  for (let start = run[0].start; start < end - fitEpsilon; ) {
    const max = start + limit >= end - fitEpsilon ? end : cleanMm(start + limit);
    const clear = (x) => slots.every((s) => x <= s.lo + fitEpsilon || x >= s.hi - fitEpsilon);
    // Keep a cutout on one blank. Prefer a seam already supported by a carcass.
    let seam =
      max === end
        ? end
        : joins.filter((j) => j > start + fitEpsilon && j <= max + fitEpsilon && clear(j)).at(-1);
    if (seam === undefined) {
      if (clear(max)) seam = max;
      else {
        const slot = slots.find((s) => max > s.lo && max < s.hi);
        seam = slot.lo > start + fitEpsilon ? slot.lo : slot.hi;
      }
    }
    result.push({ start, end: seam, oversize: seam - start > limit + fitEpsilon });
    start = seam;
  }
  return result;
}
function assemble(run, profile, limit, runNumber) {
  if (!run.length || (run.length === 1 && run[0].end - run[0].start <= limit)) return;
  const spans = segments(run, limit);
  for (const entry of run) {
    const rows = profile.key === 'stone' ? entry.model.bought : entry.model.panels;
    rows.splice(rows.indexOf(entry.item), 1);
    entry.model.solids.splice(entry.model.solids.indexOf(entry.solid), 1);
  }
  spans.forEach(({ start, end, oversize }, i) => {
    const contributing = run.filter((e) => e.end > start + fitEpsilon && e.start < end - fitEpsilon),
      first = contributing[0],
      owner = first.model;
    const key = 'run-' + profile.key + '-' + runNumber + '-' + (i + 1),
      id = owner.m.id + ':' + key;
    const moduleIds = contributing.map((e) => e.model.m.id),
      moduleNames = contributing.map((e) => e.model.m.name),
      width = cleanMm(end - start),
      label = profile.name + ' · run ' + runNumber + ', blank ' + (i + 1);
    const cutouts = contributing.flatMap((e) => {
      const cut = e.item.cutout;
      if (!cut) return [];
      const x = e.start + Number(cut.x);
      return x >= start - fitEpsilon && x + cut.width <= end + fitEpsilon
        ? [
            {
              ...cut,
              x: cleanMm(x - start),
              moduleId: e.model.m.id,
              name: e.model.m.appliance,
            },
          ]
        : [];
    });
    const ops = [
      ...(first.item.ops ?? []).filter((op) => op.kind !== 'Cutout'),
      { kind: 'Run', note: moduleNames.join(' + ') + '. Blank ' + (i + 1) + ' of ' + spans.length + '.' },
    ];
    for (const c of cutouts)
      ops.push({
        kind: 'Cutout',
        note:
          c.name +
          ' from rear left X ' +
          c.x +
          ' / Z ' +
          c.z +
          ' mm, ' +
          c.width +
          ' × ' +
          c.depth +
          ' mm. Check the matching appliance template.',
      });
    if (oversize)
      owner.warnings.push({
        moduleId: owner.m.id,
        text: label + ' requires a blank longer than ' + limit + ' mm to keep the entire cutout.',
      });
    const item = { ...first.item, id, key, name: label, label, width, moduleIds, moduleNames, cutouts, ops };
    delete item.cutout;
    if (cutouts.length === 1) item.cutout = cutouts[0];
    if (first.item.edges) {
      item.edges = [...first.item.edges];
      // Piece ends joined to the next blank have no exposed-edge band.
      item.edges[1] = i === spans.length - 1 && run.at(-1).item.edges[1];
      item.edges[3] = i === 0 && run[0].item.edges[3];
    }
    (profile.key === 'stone' ? owner.bought : owner.panels).push(item);
    owner.solids.push({
      ...first.solid,
      name: label,
      panelId: profile.key === 'stone' ? undefined : id,
      x: cleanMm(first.solid.x + start - first.start),
      w: width,
    });
  });
}
export function combineRuns(models, room) {
  if (!room.continuousRuns) return;
  for (const profile of profiles) {
    const groups = new Map();
    let runNumber = 0;
    const limit = Math.max(
      50,
      Number(room[profile.setting]) || { wt: 4100, pl: 2600, pel: 2600, stone: 3000 }[profile.key],
    );
    for (const model of models) {
      const { m } = model,
        stone = profile.key === 'stone',
        item = stone
          ? model.bought.find((p) => p.id === m.id + ':top')
          : model.panels.find((p) => p.key === profile.key);
      if (!item) continue;
      const solid = model.solids.find((s) =>
        stone ? s.kind === 'top' && s.name === 'Stone top' : s.panelId === item.id,
      );
      if (!solid) continue;
      const a = axes(m),
        start = cleanMm(a.origin + solid.x),
        cross = a.cross + ([90, 180].includes(a.angle) ? -solid.z : solid.z);
      const source = { model, item, solid, start, end: cleanMm(start + solid.w) };
      // Isolated islands, edited profiles and obstructed modules retain their own runs.
      const isolate =
        m.type === 'island' || obstruction(m, room) || m.partSettings?.[profile.key] ? m.id : '';
      const key = JSON.stringify([
        a.angle,
        cleanMm(cross),
        cleanMm(m.y + solid.y),
        cleanMm(solid.h),
        cleanMm(solid.d),
        solid.color,
        item.material,
        item.thickness,
        item.grain,
        item.band,
        item.rotate,
        item.edges?.[0],
        item.edges?.[2],
        isolate,
      ]);
      const rows = groups.get(key) ?? [];
      rows.push(source);
      groups.set(key, rows);
    }
    for (const grouped of groups.values()) {
      grouped.sort((a, b) => a.start - b.start);
      let run = [];
      for (const entry of grouped) {
        if (run.length && Math.abs(run.at(-1).end - entry.start) > 0.01) {
          assemble(run, profile, limit, ++runNumber);
          run = [];
        }
        run.push(entry);
      }
      assemble(run, profile, limit, ++runNumber);
    }
  }
}
