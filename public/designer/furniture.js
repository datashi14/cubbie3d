// Frames use rectangular sheet-stock parts. Each square leg is laminated
// from two strips so its finished section is twice the selected stock thickness.
export const furnitureTypes = ['diningTable', 'coffeeTable', 'diningChair', 'bench'];

export function frameError(m) {
  const { width, height, depth, thickness: t, legInset: inset, apronHeight: apron } = m;
  const chair = m.type === 'diningChair';
  const level = chair ? m.seatHeight : height;
  if (![width, height, depth, t, inset, apron, level].every(Number.isFinite))
    return 'Enter finite frame dimensions.';
  if (inset < 0 || width <= 2 * inset + 4 * t || depth <= (chair ? inset : 2 * inset) + 4 * t)
    return 'Allow space between the four laminated legs.';
  if (apron < t || level - t - apron < t) return 'Allow space for the apron below the surface.';
  if (chair && height - level <= t * 3)
    return 'The back must extend above the seat by more than three stock thicknesses.';
  return '';
}

export function buildFrame(m, board, addWarn) {
  const error = frameError(m);
  if (error) {
    addWarn(error);
    return;
  }
  const { width: w, height: h, depth: d, thickness: t, legInset: inset, apronHeight: apron } = m;
  const post = 2 * t;
  const chair = m.type === 'diningChair';
  const seat = chair || m.type === 'bench';
  const level = chair ? m.seatHeight : h;
  const railY = level - t - apron;
  // The chair seat starts just forward of the tall rear posts; it needs no notches.
  const rearLegZ = chair ? 0 : inset;
  const surfaceZ = chair ? rearLegZ + post : 0;
  const surface = board(
    'surface',
    seat ? 'Seat' : 'Tabletop',
    'xz',
    0,
    level - t,
    surfaceZ,
    w,
    t,
    d - surfaceZ,
    {
      edges: [true, true, true, true],
    },
  );
  surface?.ops.push({
    kind: 'Frame assembly',
    note: 'Dry-fit the apron frame and transfer attachment positions for your chosen fittings.',
  });
  for (const [end, z] of [
    ['Rear', rearLegZ],
    ['Front', d - inset - post],
  ]) {
    for (const [side, x] of [
      ['left', inset],
      ['right', w - inset - post],
    ]) {
      const length = chair && end === 'Rear' ? h : level - t;
      for (const [index, dx] of [
        [1, 0],
        [2, t],
      ]) {
        const leg = board(
          'leg-' + end + '-' + side + '-' + index,
          end + ' ' + side + ' leg ply ' + index,
          'zy',
          x + dx,
          0,
          z,
          t,
          length,
          post,
          { edges: [false, false, false, false] },
        );
        if (leg && index === 1 && !leg.ops.some((op) => op.kind === 'Edited face'))
          leg.glueRegions = [
            {
              face: 'Mating face toward second ply',
              x: 0,
              y: 0,
              width: leg.width,
              height: leg.height,
              mateKey: 'leg-' + end + '-' + side + '-2',
              label: 'Laminate the leg pair',
              mateFace: 'Mating face toward first ply',
            },
          ];
        leg?.ops.push({
          kind: 'Leg lamination',
          note: 'Face-laminate the two matching strips, align their ends and finish the exposed edges together.',
        });
      }
    }
    const apronZ = chair && end === 'Rear' ? surfaceZ - t : z + (post - t) / 2;
    board(
      'apron-' + end,
      end + ' apron',
      'xy',
      inset + post,
      railY,
      apronZ,
      w - 2 * (inset + post),
      apron,
      t,
      { edges: [false, false, false, false] },
    );
  }
  for (const [side, x] of [
    ['Left', inset],
    ['Right', w - inset - post],
  ]) {
    board(
      'apron-' + side,
      side + ' apron',
      'zy',
      x + (post - t) / 2,
      railY,
      rearLegZ + post,
      t,
      apron,
      d - inset - rearLegZ - 2 * post,
      { grain: 'width', edges: [false, false, false, false] },
    );
  }
  if (chair) {
    const ledge = board(
      'seat-ledge',
      'Rear seat cleat',
      'xz',
      inset + post,
      level - 2 * t,
      surfaceZ,
      w - 2 * (inset + post),
      t,
      t,
      { edges: [false, false, false, false] },
    );
    ledge?.ops.push({
      kind: 'Seat support',
      note: 'Fix the cleat flush with the upper edge of the rear apron to support the rear seat edge.',
    });
    const backHeight = Math.min(140, h - level - t);
    board(
      'backrest',
      'Backrest',
      'xy',
      inset + post,
      h - backHeight,
      rearLegZ + (post - t) / 2,
      w - 2 * (inset + post),
      backHeight,
      t,
      { edges: [true, true, true, true] },
    );
  }
}
