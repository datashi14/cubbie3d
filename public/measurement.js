// Remove binary arithmetic residue without rounding a cut to a shop increment.
export const cleanMm = (value) => Number(value.toPrecision(15));
export const fitEpsilon = 1e-8;
export const sameLength = (a, b) => Math.abs(a - b) <= fitEpsilon;

export const rangesOverlap = (a, lengthA, b, lengthB) =>
  Math.min(a + lengthA, b + lengthB) - Math.max(a, b) > fitEpsilon;
