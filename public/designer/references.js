export const referenceTypes = {
  bedReference: 'Bed',
  sofaReference: 'Sofa',
  armchairReference: 'Armchair',
};

export function buildReference(m, solid) {
  const { width: w, height: h, depth: d, color, type } = m;
  const add = (label, x, y, z, width, height, depth, shade = color) =>
    solid(label, x, y, z, width, height, depth, shade, { kind: 'furniture reference' });
  if (type === 'bedReference') {
    const edge = Math.min(w, d) * 0.04;
    add('Bed frame', 0, h * 0.11, 0, w, h * 0.21, d);
    add('Headboard', 0, h * 0.11, 0, w, h * 0.89, edge);
    add('Mattress', edge, h * 0.32, edge, w - 2 * edge, h * 0.21, d - 2 * edge, '#e9e2d0');
    add('Blanket', edge, h * 0.53, d * 0.38, w - 2 * edge, h * 0.035, d * 0.58, '#a4aa98');
    for (const x of [w * 0.12, w * 0.56])
      add('Pillow', x, h * 0.53, d * 0.1, w * 0.32, h * 0.075, d * 0.18, '#f6efe0');
    return;
  }
  const arm = Math.min(w * 0.16, d * 0.13);
  add('Upholstered base', 0, h * 0.09, 0, w, h * 0.38, d);
  add('Backrest', 0, h * 0.43, 0, w, h * 0.57, d * 0.24);
  for (const x of [0, w - arm]) add('Armrest', x, h * 0.4, d * 0.24, arm, h * 0.28, d * 0.76);
  const seats = type === 'sofaReference' ? 3 : 1;
  const seat = (w - 2 * arm) / seats;
  for (let i = 0; i < seats; i++)
    add('Seat cushion', arm + seat * i, h * 0.47, d * 0.24, seat * 0.97, h * 0.11, d * 0.73);
}
