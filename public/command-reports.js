import { buildBuyingList } from './shopping-list.js';
// Reports consume the same geometry, stock allocator and document generators as the editors.
import { buildProject } from './designer/model.js';
import {
  drillingHtml,
  workshopRows,
  workshopDocument,
  stoneHtml,
  routerFile,
  elevationSvg,
} from './designer/documents.js';
import { costJob, allocateBands } from './ops-model.js';
import { workspacePriceCurrency } from './ops-currency.js';
import { optimize } from './optimizer.js';

const groupHardware = (items) => {
  const counts = new Map();
  for (const item of items) {
    const key = item.sku || item.name;
    if (!counts.has(key)) counts.set(key, { sku: item.sku, name: item.name, qty: 0 });
    counts.get(key).qty += item.qty;
  }
  return [...counts.values()];
};
export function projectReport(p, args, workspace = {}) {
  const { kind, id, panel, angle = 0, language = 'en' } = args;
  const data = buildProject(p);
  if (id && !data.modules.some((v) => v.m.id === id)) throw Error('Unknown cabinet ' + id);
  const includes = (row) => !id || row.moduleId === id || row.moduleIds?.includes(id);
  const scoped = {
    ...data,
    modules: data.modules.filter((v) => !id || v.m.id === id),
    parts: data.parts.filter(includes),
    hardware: data.hardware.filter(includes),
    bought: data.bought.filter(includes),
  };
  const summary = (body) => ({
    name: kind + '.json',
    type: 'application/json',
    content: JSON.stringify(body, null, 2),
  });
  const stock = (workspace.stock || []).filter((r) => r.sourceProjectId !== p.id);
  if (kind === 'bill_of_materials')
    return summary({
      parts: scoped.parts.map(
        ({ name, material, width, height, thickness, qty, band, edges, grain, rotate, paint }) => ({
          name,
          material,
          width,
          height,
          thickness,
          qty,
          band,
          edges,
          grain,
          rotate,
          paint,
        }),
      ),
      hardware: groupHardware(scoped.hardware),
      purchased: scoped.bought,
    });
  if (kind === 'construction_checks')
    return summary({
      warnings: data.warnings.filter(includes),
      shelves: scoped.parts
        .filter((r) => r.sag !== undefined)
        .map((r) => ({ part: r.name, estimatedSag: r.sag, span: r.width })),
    });
  if (kind === 'shopping_list')
    return summary(
      buildBuyingList(
        id ? { ...p, modules: scoped.modules.map(({ m }) => m), parts: p.parts.filter(includes) } : p,
        workspace,
      ),
    );
  if (kind === 'estimate') {
    const bom =
      !id && (p.costSource === 'plan' || !p.modules.length)
        ? { parts: p.parts, hardware: [], bought: [] }
        : scoped;
    return summary(
      costJob({
        ...bom,
        stock,
        catalog: workspace.catalog || [],
        terms: { ...workspace.terms, currency: workspacePriceCurrency(workspace) },
        settings: p.settings,
      }),
    );
  }
  if (kind === 'edge_stock')
    return summary(allocateBands(id ? scoped.parts : p.parts, stock, 10, p.settings.band || ''));
  if (kind === 'cut_plan')
    return summary(optimize(id ? p.parts.filter(includes) : p.parts, p.settings, stock));
  if (kind === 'drilling_cards')
    return {
      name: 'drilling-cards.html',
      type: 'text/html',
      content: workshopDocument(
        'Drilling cards',
        drillingHtml(p, scoped, { lang: language, rows: workshopRows(p, data) }),
        language,
      ),
    };
  if (kind === 'stone_order')
    return {
      name: 'stone-order.html',
      type: 'text/html',
      content: workshopDocument('Stone order', stoneHtml(p, scoped, language), language),
    };
  if (kind === 'elevation')
    return {
      name: 'elevation.svg',
      type: 'image/svg+xml',
      content: elevationSvg(p, scoped, angle, args.note || ''),
    };
  const part = scoped.parts.find((r) => r.id === panel || (id && r.key === panel));
  if (!part?.notch) throw Error('Select a panel with a handleless profile notch.');
  const format = kind === 'router_svg' ? 'svg' : 'dxf';
  return {
    name: 'router-template.' + format,
    type: format === 'svg' ? 'image/svg+xml' : 'application/dxf',
    content: routerFile(part, format, args.stripDepth || 100),
  };
}
