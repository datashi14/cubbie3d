// Material definitions describe one purchasable blank. All physical sizes are in mm.
import { uid } from './ui.js';
import { buildModule } from './designer/model.js';
import { quoteCurrency, legacyCurrencies, workspacePriceCurrency } from './ops-currency.js';

const inches = (value) => Number((value * 25.4).toFixed(8));
const panelLength = inches(96);
const panelWidth = inches(48);

function material(id, name, family, nominal, thickness, color, options = {}) {
  return Object.freeze({
    id,
    name,
    family,
    nominal,
    thickness,
    color,
    width: panelLength,
    height: panelWidth,
    grain: 'length',
    finish: 'Unfinished',
    band: '',
    price: null,
    ...options,
  });
}

const starterMaterials = Object.freeze([
  material('birch-3-4', 'Birch plywood', 'Plywood', '3/4 in', 18, '#d9bc90', { band: 'Birch veneer' }),
  material('maple-3-4', 'Prefinished maple plywood', 'Plywood', '3/4 in', 18, '#decba7', {
    finish: 'Clear satin',
    band: 'Maple veneer',
  }),
  material('walnut-1-2', 'Walnut plywood', 'Plywood', '1/2 in', 12, '#8e6d54', { band: 'Walnut veneer' }),
  material('backing-1-4', 'Birch backing plywood', 'Plywood', '1/4 in', 6, '#cfb286'),
  material('mdf-3-4', 'Paint-grade MDF', 'MDF', '3/4 in', inches(0.75), '#ba9067', {
    grain: 'none',
    finish: 'Ready for primer',
  }),
  material('melamine-white', 'White melamine', 'Melamine', '3/4 in', inches(0.75), '#eeede5', {
    grain: 'none',
    finish: 'White laminate',
    band: 'White PVC',
  }),
  material('particleboard', 'Particleboard', 'Particleboard', '5/8 in', inches(0.625), '#bea27c', {
    grain: 'none',
  }),
  material('hardboard', 'Hardboard', 'Hardboard', '1/8 in', inches(0.125), '#927253', { grain: 'none' }),
  material('oak-board', 'White oak board', 'Hardwood', '3/4 in surfaced', inches(0.75), '#b58e63', {
    height: inches(5.5),
  }),
  material('maple-board', 'Hard maple board', 'Hardwood', '3/4 in surfaced', inches(0.75), '#e0c69e', {
    height: inches(5.5),
  }),
  material('pine-board', 'Pine board', 'Softwood', '1 × 8', inches(0.75), '#deb588', {
    height: inches(7.25),
  }),
  material('bamboo', 'Bamboo panel', 'Bamboo', '3/4 in', inches(0.75), '#ce9d60', { finish: 'Sanded' }),
]);

export function materialLibrary(state = {}) {
  return [...(state.customMaterials || []), ...starterMaterials];
}

function stringField(v, max, label, required = false) {
  if (typeof v !== 'string' || v.length > max || (required && !v.trim())) throw Error('Check ' + label + '.');
  return v.trim();
}
function dimension(v, min, max, label) {
  if (!Number.isFinite(v) || v < min || v > max) throw Error('Check ' + label + '.');
  return v;
}
export function checkedMaterial(row) {
  if (!row || Array.isArray(row) || typeof row !== 'object') throw Error('Invalid material record.');
  const { id, name, family, nominal, thickness, width, height, color, grain, finish, band, price } = row;
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color) || !['length', 'none'].includes(grain))
    throw Error('Invalid material color or grain.');
  return {
    id: stringField(id, 128, 'material ID', true),
    name: stringField(name, 120, 'material name', true),
    family: stringField(family, 80, 'material family', true),
    nominal: stringField(nominal, 80, 'nominal size'),
    thickness: dimension(thickness, 0.1, 1000, 'actual thickness'),
    width: dimension(width, 1, 100000, 'blank length'),
    height: dimension(height, 1, 100000, 'blank width'),
    color,
    grain,
    finish: stringField(finish, 120, 'finish'),
    band: stringField(band, 120, 'edge band'),
    price: price == null ? null : dimension(price, 0, 1e12, 'blank price in USD'),
  };
}
export function checkedCustomMaterials(rows = []) {
  if (!Array.isArray(rows) || rows.length > 1000)
    throw Error('A workspace supports up to 1,000 custom materials.');
  const ids = new Set(starterMaterials.map((r) => r.id)),
    names = new Set(starterMaterials.map((r) => r.name.toLowerCase()));
  return rows.map((raw) => {
    const row = checkedMaterial(raw),
      key = row.name.toLowerCase();
    if (ids.has(row.id) || names.has(key)) throw Error('Choose a unique material name and ID.');
    ids.add(row.id);
    names.add(key);
    return row;
  });
}
export function saveCustomMaterial(state, row) {
  const rows = [...(state.customMaterials || [])],
    index = rows.findIndex((r) => r.id === row.id);
  if (index < 0) rows.push(row);
  else rows[index] = row;
  state.customMaterials = checkedCustomMaterials(rows);
}
export function applyMaterialToSheet(project, material) {
  const r = checkedMaterial(material);
  project.settings = {
    ...project.settings,
    material: r.name,
    width: r.width,
    height: r.height,
    thickness: r.thickness,
    grain: r.grain,
    band: r.band,
  };
}
export function applyMaterialToModule(project, moduleId, target, material) {
  const r = checkedMaterial(material),
    m = project.modules.find((row) => row.id === moduleId);
  if (!m) throw Error('Select a cabinet in this project.');
  let changes;
  if (target === 'case') {
    if (m.type === 'custom') {
      if (r.thickness < 1 || r.thickness > 150) throw Error('Custom panel stock must be 1–150 mm thick.');
    } else if (
      r.thickness < 6 ||
      r.thickness > 60 ||
      2 * r.thickness >= Math.min(m.width, m.height, m.depth)
    ) {
      throw Error('Choose a frame thickness of 6–60 mm that fits the design.');
    }
    changes = {
      material: r.name,
      thickness: r.thickness,
      color: r.color,
      caseBand: r.band,
      caseGrain: r.grain,
    };
    if (
      m.type !== 'custom' &&
      !buildModule({ ...m, ...changes }).panels.some(
        (p) => p.material === r.name && p.thickness === r.thickness,
      )
    )
      throw Error('This design has no matching carcass or frame panels at that thickness.');
  } else if (target === 'back') {
    if (
      r.thickness < 1 ||
      r.thickness > 36 ||
      r.thickness >= m.depth - (m.back === 'groove' ? (m.backset ?? 12) : 0)
    )
      throw Error('Choose a back thickness of 1–36 mm that fits the cabinet.');
    changes = { backMaterial: r.name, backThickness: r.thickness, backColor: r.color, backGrain: r.grain };
    if (!buildModule({ ...m, ...changes }).panels.some((p) => p.key === 'back' && p.material === r.name))
      throw Error('This design has no available cabinet back panel.');
  } else throw Error('Choose a supported board position.');
  Object.assign(m, changes);
}

export function addMaterialStock(state, material, qty, price = material.price) {
  const r = checkedMaterial({ ...material, price });
  if (!Number.isInteger(qty) || qty < 1 || qty > 10000) throw Error('Enter 1–10,000 blanks.');
  if (r.price != null && workspacePriceCurrency(state) !== quoteCurrency && legacyCurrencies(state).length) {
    throw Error('Convert existing prices in Costs & proposals before adding USD stock.');
  }
  const stock = state.stock || [];
  if (stock.length >= 5000) throw Error('This workspace already contains 5,000 stock entries.');
  const row = {
    id: uid(),
    name: r.name,
    material: r.name,
    kind: 'sheet',
    qty,
    price: r.price,
    width: r.width,
    height: r.height,
    thickness: r.thickness,
    decor: r.finish,
    recipeId: r.id,
  };
  if (r.price != null && !legacyCurrencies(state).length)
    state.terms = { ...state.terms, currency: quoteCurrency };
  state.stock = [...stock, row];
  return row;
}
