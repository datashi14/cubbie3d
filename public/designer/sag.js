// Elastic grillage, three degrees of freedom per node: vertical displacement
// and slope about each grid direction. Each strip gets a tributary width.
// Rotational springs along each strip model torsion between adjacent nodes.
const cache = new Map();
export function shelfDeflection(span, depth, t, settings = {}) {
  const {
    load = 30,
    modulus = 4000,
    density = 650,
    creep = 1,
    pins = true,
    rear = false,
    centre = false,
    lamination = 1,
  } = settings;
  const key = JSON.stringify([span, depth, t, load, modulus, density, creep, pins, rear, centre, lamination]);
  if (cache.has(key)) return cache.get(key);
  if (Math.min(span, depth, t, modulus) <= 0) return { max: 0, grid: [] };
  const nx = 6,
    nz = 4,
    dx = span / nx,
    dz = depth / nz,
    total = (nx + 1) * (nz + 1) * 3;
  const K = Array.from({ length: total }, () => new Float64Array(total)),
    F = new Float64Array(total),
    constrained = new Set();
  const id = (i, j) => (j * (nx + 1) + i) * 3;
  function element(a, b, len, breadth, axis) {
    const ei = ((modulus * breadth * t ** 3) / 12) * lamination;
    const k = ei / len ** 3,
      l = len;
    const sub = [
      [12, 6 * l, -12, 6 * l],
      [6 * l, 4 * l * l, -6 * l, 2 * l * l],
      [-12, -6 * l, 12, -6 * l],
      [6 * l, 2 * l * l, -6 * l, 4 * l * l],
    ];
    const v = [a, a + axis, b, b + axis];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) K[v[i]][v[j]] += sub[i][j] * k;
    const torsion = (((modulus / (2 * (1 + 0.3))) * breadth * t ** 3) / (3 * len)) * lamination * 0.5;
    const ar = a + 3 - axis,
      br = b + 3 - axis;
    K[ar][ar] += torsion;
    K[br][br] += torsion;
    K[ar][br] -= torsion;
    K[br][ar] -= torsion;
  }
  const pressure = ((load + ((density * t) / 1000) * (lamination > 1 ? 2 : 1)) * 9.81) / 1e6;
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const a = id(i, j),
        wx = dx * (i === 0 || i === nx ? 0.5 : 1),
        wz = dz * (j === 0 || j === nz ? 0.5 : 1);
      F[a] = pressure * wx * wz;
      if (
        ((i === 0 || i === nx) && (!pins || j === 0 || j === nz)) ||
        (rear && j === 0) ||
        (centre && i === nx / 2)
      )
        constrained.add(a);
      if (i < nx) element(a, id(i + 1, j), dx, wz, 1);
      if (j < nz) element(a, id(i, j + 1), dz, wx, 2);
    }
  const supports = [...constrained].map((index) => ({ index, coefficients: [...K[index]], load: F[index] }));
  for (const a of constrained) {
    K[a].fill(0);
    for (let k = 0; k < total; k++) K[k][a] = 0;
    K[a][a] = 1;
    F[a] = 0;
  }
  // Symmetric positive definite system after simple supports are applied.
  for (let i = 0; i < total; i++)
    for (let j = 0; j <= i; j++) {
      let value = K[i][j];
      for (let k = 0; k < j; k++) value -= K[i][k] * K[j][k];
      K[i][j] = i === j ? Math.sqrt(Math.max(value, 1e-10)) : value / K[j][j];
    }
  for (let i = 0; i < total; i++) {
    for (let j = 0; j < i; j++) F[i] -= K[i][j] * F[j];
    F[i] /= K[i][i];
  }
  for (let i = total - 1; i >= 0; i--) {
    for (let j = i + 1; j < total; j++) F[i] -= K[j][i] * F[j];
    F[i] /= K[i][i];
  }
  const grid = Array.from({ length: nz + 1 }, (_, j) =>
    Array.from({ length: nx + 1 }, (_, i) => Math.max(0, F[id(i, j)] * creep)),
  );
  const reactions = supports.map(({ index, coefficients, load }) => {
    const node = index / 3;
    return {
      column: node % (nx + 1),
      row: Math.floor(node / (nx + 1)),
      force: load - coefficients.reduce((sum, coefficient, k) => sum + coefficient * F[k], 0),
    };
  });
  const result = { max: Math.round(Math.max(...grid.flat()) * 10) / 10, grid, reactions };
  if (cache.size > 200) cache.clear();
  cache.set(key, result);
  return result;
}

export function plateSag(...args) {
  return shelfDeflection(...args).max;
}
