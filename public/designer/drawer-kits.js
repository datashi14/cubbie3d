// Board deductions (mm) are keyed to series and box height. Consult the
// manufacturer's fitting sheet for the ordered article and mounting holes.
const vertex = {
  bottomAllowance: 19,
  backAllowance: 42,
  lengthAllowance: 10,
  lengths: [300, 350, 400, 450, 500],
  clearance: 5,
};
const merivo = {
  bottomAllowance: 51,
  backAllowance: 51,
  lengthAllowance: 26,
  lengths: [300, 350, 400, 450, 500, 550],
  clearance: 5,
};
const simplex = {
  bottomAllowance: 14,
  backAllowance: 14,
  lengthAllowance: 20,
  lengths: [440, 490],
  clearance: 5,
};
const builds = (prefix, base, pairs) =>
  Object.fromEntries(
    pairs.map(([suffix, h, backH]) => [prefix + ' ' + suffix, { ...base, height: h, backH }]),
  );
export const drawerKits = {
  ...builds('Emuca Vertex', vertex, [
    ['H83', 83, 53],
    ['H93', 93, 63],
    ['H131', 131, 101],
    ['H178', 178, 148],
    ['H242', 242, 212],
  ]),
  ...builds('Emuca Vertex Push', { ...vertex, lengths: [350, 400, 450, 500], sync: true }, [
    ['H93', 93, 63],
    ['H131', 131, 101],
    ['H178', 178, 148],
  ]),
  ...builds('Emuca Simplex', simplex, [
    ['H88', 88, 63],
    ['H159', 159, 133],
  ]),
  ...builds('Blum MERIVOBOX', merivo, [['K', 121, 121]]),
};
