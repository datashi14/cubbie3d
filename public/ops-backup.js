import { checkedBuyingPlan } from './shopping-list.js';
import { checkComponents } from './designer/custom.js';
import { quoteCurrency, unknownCurrency, fixedAmounts, workspacePriceCurrency } from './ops-currency.js';
import { uid, baseTerms, standardOffcuts } from './ops-model.js';
import { checkedCustomMaterials } from './materials-model.js';

const problem = (message) => {
  throw new Error(message);
};
const record = (v) => v && typeof v === 'object' && !Array.isArray(v);
const list = (v, limit, label) => {
  if (!Array.isArray(v) || v.length > limit)
    problem(label + ' exceeds the supported size or has an invalid format.');
  return v;
};
const range = (v, min, max, integer = false) => {
  if (typeof v !== 'number' && typeof v !== 'string') return false;
  return (
    String(v).trim() !== '' &&
    Number.isFinite(+v) &&
    +v >= min &&
    +v <= max &&
    (!integer || Number.isInteger(+v))
  );
};
const optional = (v, min, max, integer = false) => v == null || range(v, min, max, integer);
const words = (v, max = 256) => typeof v === 'string' && v.length <= max;
function parseFile(text) {
  return JSON.parse(text, (k, v) => {
    if (['__proto__', 'prototype', 'constructor'].includes(k)) problem('Unsupported property in backup.');
    return v;
  });
}
const identity = (v, label) => {
  if (
    !Array.isArray(v) ||
    new Set(v.map((x) => x.id)).size !== v.length ||
    v.some((x) => !words(x.id) || !x.id)
  )
    problem('Invalid or duplicate ' + label + ' identifiers.');
};
function checkedProject(p) {
  if (!record(p) || !words(p.name) || !(Array.isArray(p.parts) || Array.isArray(p.modules)))
    problem('Choose a Cubbie3D project JSON file.');
  if (p.parts != null && !Array.isArray(p.parts)) problem('Invalid cut list.');
  for (const part of p.parts ?? []) {
    if (
      !record(part) ||
      !optional(part.qty, 1, 500, true) ||
      !range(part.width, 0.01, 100000) ||
      !range(part.height, 0.01, 100000) ||
      !words(part.name ?? '') ||
      !words(part.material ?? '') ||
      (part.edges != null &&
        (!Array.isArray(part.edges) ||
          part.edges.length > 4 ||
          part.edges.some((e) => typeof e !== 'boolean' && typeof e !== 'string')))
    )
      problem('Invalid cut-list part dimensions, edge settings, or quantities.');
  }
  for (const m of list(p.modules ?? [], 150, 'Cabinet design')) {
    if (
      !record(m) ||
      !['width', 'height', 'depth'].every((k) => range(m[k], 1, 10000)) ||
      ['shelves', 'doors', 'drawers', 'sections'].some((k) => !optional(m[k], 0, 32, true)) ||
      ['x', 'y', 'z', 'angle'].some((k) => !optional(m[k], -100000, 100000)) ||
      ['material', 'frontMaterial', 'backMaterial', 'name', 'type'].some((k) => m[k] != null && !words(m[k]))
    )
      problem('Invalid cabinet dimensions or configuration.');
  }
  for (const m of p.modules || []) {
    if (m.type === 'custom') checkComponents(m.components);
    if (m.pantryStorage != null) {
      const limits = {
        elevation: [0, 12000],
        depth: [25, 12000],
        height: [40, 12000],
        thickness: [6, 80],
        runnerLength: [200, 1200],
      };
      if (
        !record(m.pantryStorage) ||
        Object.keys(m.pantryStorage).length > 512 ||
        Object.entries(m.pantryStorage).some(
          ([key, dims]) =>
            !/^(?:(?:sh|df|full-df)\d+-\d+|rack-\d+-\d+-base|pantry-divider-\d+)$/.test(key) ||
            !record(dims) ||
            Object.entries(dims).some(
              ([field, value]) =>
                !Object.hasOwn(limits, field) ||
                typeof value !== 'number' ||
                !range(value, ...limits[field]) ||
                (key.startsWith('rack-') && field === 'depth' && value > 160),
            ),
        )
      )
        problem('Invalid pantry storage dimensions.');
    }
    if (
      m.cells &&
      (!record(m.cells) ||
        Object.keys(m.cells).length > 32 ||
        Object.values(m.cells).some(
          (c) => !record(c) || !optional(c.shelves, 0, 32, true) || !optional(c.drawers, 0, 32, true),
        ))
    )
      problem('Invalid cabinet section.');
    if (
      m.partSettings &&
      (!record(m.partSettings) ||
        Object.keys(m.partSettings).length > 5000 ||
        Object.values(m.partSettings).some((o) => !record(o) || (o.edges && !Array.isArray(o.edges))))
    )
      problem('Invalid cabinet panel override.');
  }
  if (
    p.settings != null &&
    (!record(p.settings) ||
      !optional(p.settings.width, 1, 100000) ||
      !optional(p.settings.height, 1, 100000) ||
      !optional(p.settings.kerf, 0, 100) ||
      !optional(p.settings.margin, 0, 1000))
  )
    problem('Invalid sheet settings.');
  if (
    p.room != null &&
    (!record(p.room) ||
      !['width', 'height', 'depth'].every((k) => optional(p.room[k], 1, 100000)) ||
      !list(p.room.features || [], 1000, 'Room features').every(record))
  )
    problem('Invalid room geometry.');
  if (p.cabinetPresets) {
    for (const preset of list(p.cabinetPresets, 100, 'Project cabinet presets')) {
      if (!record(preset) || !words(preset.name) || !record(preset.module))
        problem('Invalid project cabinet preset.');
      checkedProject({ name: preset.name, modules: [preset.module] });
    }
  }
  if (p.offer != null) {
    if (!record(p.offer) || !list(p.offer.options, 4, 'Proposal options').length)
      problem('Invalid proposal settings.');
    if (
      p.offer.currency != null &&
      p.offer.currency !== unknownCurrency &&
      !/^[A-Z]{3}$/.test(p.offer.currency)
    )
      problem('Invalid proposal currency.');
    for (const o of p.offer.options) {
      if (
        !record(o) ||
        !words(o.name) ||
        !list(o.extras, 100, 'Extra charges').every(
          (e) => record(e) && words(e.name) && range(e.amount, 0, 1e10),
        ) ||
        ['markup', 'labor', 'tax'].some((k) => !optional(o[k], 0, 100000)) ||
        !optional(o.discount, 0, o.discountType === 'fixed' ? 1e10 : 100000)
      )
        problem('Invalid proposal option.');
    }
  }
  const c = structuredClone(p);
  if (p.buyingPlan != null) c.buyingPlan = checkedBuyingPlan(p.buyingPlan);
  if (c.offer) delete c.offer.share;
  delete c.serverVersion;
  delete c.serverId;
  delete c.remote;
  const parts = (c.parts || []).map((r) => ({
    ...r,
    id: r.id || uid(),
    name: r.name || 'Part',
    width: +r.width,
    height: +r.height,
    qty: +(r.qty ?? 1),
    rotate: r.rotate !== false,
    edges: r.edges || [false, false, false, false],
  }));
  const modules = (c.modules || []).map((m) => ({ ...m, id: m.id || uid() }));
  identity(parts, 'part');
  identity(modules, 'cabinet');
  return { ...c, id: p.id || uid(), parts, modules, settings: p.settings || {} };
}
export function copyProject(project, fallbackCurrency = unknownCurrency) {
  const result = checkedProject(project);
  if (result.offer && !result.offer.currency) {
    const hasAmount = fixedAmounts(result.offer).some(([row, key]) => Number(row[key]) > 0);
    result.offer.currency = hasAmount ? fallbackCurrency : quoteCurrency;
  }
  return result;
}
export function decodeProject(text) {
  const doc = parseFile(text);
  const p = copyProject(['benchwork-project', 'cubbie3d-project'].includes(doc?.format) ? doc.project : doc);
  return { ...p, id: uid(), updatedAt: new Date().toISOString() };
}

function checkedAssemblies(rows = []) {
  const presets = list(rows, 1000, 'Assembly presets').map((preset) => {
    if (
      !record(preset) ||
      !words(preset.name) ||
      !preset.name.trim() ||
      !list(preset.modules, 150, 'Assembly modules').length
    )
      problem('Invalid assembly preset.');
    const { modules } = checkedProject({ name: preset.name, modules: preset.modules });
    return { id: preset.id, name: preset.name, modules };
  });
  identity(presets, 'assembly preset');
  return presets;
}

export function backupWorkspace(state) {
  const currency = workspacePriceCurrency(state);
  return {
    format: 'cubbie3d-workspace',
    version: 1,
    activeId: state.activeId,
    projects: state.projects.map((p) => copyProject(p, currency)),
    stock: structuredClone(state.stock || []),
    catalog: structuredClone(state.catalog || []),
    terms: structuredClone({ ...baseTerms, ...state.terms, currency }),
    offcutRule: structuredClone(state.offcutRule || standardOffcuts),
    snapshots: structuredClone(state.snapshots || {}),
    cabinetPresets: structuredClone(state.cabinetPresets || []),
    customMaterials: checkedCustomMaterials(state.customMaterials),
    assemblyPresets: checkedAssemblies(state.assemblyPresets),
  };
}
export function decodeWorkspace(text) {
  const d = parseFile(text);
  if (!record(d) || !['benchwork-workspace', 'cubbie3d-workspace'].includes(d.format) || d.version !== 1)
    problem('Choose a Cubbie3D workspace backup.');
  const projects = list(d.projects, 250, 'Projects').map(checkedProject);
  if (!projects.length) problem('A workspace needs at least one project.');
  identity(projects, 'project');
  const stock = list(d.stock, 5000, 'Inventory');
  for (const item of stock) {
    if (
      !record(item) ||
      !['band', 'sheet', 'offcut'].includes(item.kind) ||
      !words(item.name) ||
      !words(item.material ?? '') ||
      !range(item.width, 0.001, 1e6) ||
      !range(item.height, 0.001, 1e8) ||
      !range(item.qty, 0, 10000, true) ||
      !optional(item.price, 0, 1e12) ||
      !optional(item.thickness, 0, 10000)
    )
      problem('Invalid stock record.');
  }
  identity(stock, 'inventory');
  const catalog = list(d.catalog, 10000, 'Supplier catalogue');
  for (const a of catalog) {
    if (
      !record(a) ||
      !words(a.sku) ||
      !a.sku ||
      !words(a.name) ||
      !range(a.packQty, 0.001, 1e9) ||
      !range(a.packPrice, 0, 1e10) ||
      !optional(a.discount, 0, 100) ||
      !optional(a.onHand, 0, 1e10) ||
      !optional(a.minimum, 0, 1e10)
    )
      problem('Invalid supplier record.');
  }
  const terms = { ...baseTerms, ...d.terms };
  if (
    (d.terms != null && !record(d.terms)) ||
    (terms.currency !== unknownCurrency && !/^[A-Z]{3}$/.test(terms.currency)) ||
    !words(terms.logo, 350000) ||
    !['waste', 'markup', 'labor', 'tax', 'advance', 'validDays'].every((k) =>
      range(terms[k], 0, k === 'advance' || k === 'tax' ? 100 : 1e6),
    )
  )
    problem('Invalid workshop pricing settings.');
  const offcutRule = { ...standardOffcuts, ...d.offcutRule };
  if (Object.keys(standardOffcuts).some((k) => !range(offcutRule[k], 0, 100000)))
    problem('Invalid offcut rules.');
  const snapshots = {};
  if (!record(d.snapshots)) problem('Invalid revision library.');
  for (const p of projects) {
    if (!Object.hasOwn(d.snapshots, p.id)) continue;
    snapshots[p.id] = list(d.snapshots[p.id], 10, 'Revisions').map((s) => {
      if (!record(s) || !words(s.id) || !Number.isFinite(Date.parse(s.at)))
        problem('Invalid project revision.');
      return { id: s.id, at: s.at, project: checkedProject(s.project) };
    });
  }
  const cabinetPresets = list(d.cabinetPresets || [], 1000, 'Cabinet presets');
  for (const entry of cabinetPresets) {
    if (!record(entry) || !words(entry.name) || !record(entry.module)) problem('Invalid preset.');
    checkedProject({ name: entry.name, modules: [entry.module] });
  }
  terms.currency = workspacePriceCurrency({ terms: d.terms, stock, catalog, projects, snapshots });
  return {
    projects,
    stock,
    catalog,
    snapshots,
    terms,
    offcutRule,
    cabinetPresets,
    customMaterials: checkedCustomMaterials(d.customMaterials),
    assemblyPresets: checkedAssemblies(d.assemblyPresets),
    activeId: projects.some((p) => p.id === d.activeId) ? d.activeId : projects[0].id,
  };
}
