import {
  quoteCurrency,
  unknownCurrency,
  legacyCurrencies,
  convertPricingToUsd,
  workspacePriceCurrency,
} from './ops-currency.js';
import {
  baseTerms,
  standardOffcuts,
  uid,
  materialKey,
  purchaseCost,
  collectOffcuts,
  allocateBands,
  parseCatalog,
  costJob,
  defaultOption,
  makeProposal,
} from './ops-model.js';
import {
  esc,
  opt,
  action,
  field,
  select,
  area,
  fmt,
  cash,
  dialog,
  download,
  readFile,
  styles,
} from './ops-ui.js';
import { documentHtml, printProposal, customerSnapshot, languages } from './ops-proposal.js';
import { buildProject } from './designer/model.js';
import { createView } from './designer/view.js';
import { optimize } from './optimizer.js';
import { decodeProject, backupWorkspace, decodeWorkspace } from './ops-backup.js';
export { mountSharedProposal } from './ops-proposal.js';

const save = (ctx, say) => {
  ctx.save();
  if (say) ctx.notify(say);
};
const button = (id, label, data = '') => action(id, label, '', data);
const stat = (title, value) =>
  '<div class="op-stat"><span>' + esc(title) + '</span><b>' + esc(value) + '</b></div>';
const box = (title, content, control = '') =>
  '<section class="op-box"><div class="op-heading"><h2>' +
  esc(title) +
  '</h2>' +
  control +
  '</div>' +
  content +
  '</section>';
const top = (title, sub, controls = '', userText = false) =>
  '<header class="op-top"><div><h1>' +
  esc(title) +
  '</h1><p' +
  (userText ? ' translate="no"' : '') +
  '>' +
  esc(sub) +
  '</p></div><div class="op-actions">' +
  controls +
  '</div></header>';
const table = (heads, rows, empty) =>
  rows.length
    ? '<div class="op-scroll"><table><thead><tr>' +
      heads.map((h) => '<th>' + esc(h) + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows.map((row) => '<tr>' + row.map((cell) => '<td>' + cell + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div>'
    : '<p class="op-empty">' + esc(empty) + '</p>';
const range = 'min="0" max="100" step="0.01" required';
const numeric = (name, label, val, attrs = 'min="0" step="any" required') =>
  field(name, label, val, 'number', attrs);
const kinds = { sheet: 'Sheet', offcut: 'Offcut', band: 'Edge band' };
const kindsSelect = (selected) =>
  Object.entries(kinds)
    .map(([v, l]) => opt(v, l, selected))
    .join('');
function init(ctx) {
  ctx.state.stock ??= [];
  ctx.state.catalog ??= [];
  ctx.state.snapshots ??= {};
  ctx.state.offcutRule ??= { ...standardOffcuts };
  const sourceCurrency = workspacePriceCurrency(ctx.state);
  ctx.state.terms = { ...baseTerms, ...ctx.state.terms, currency: sourceCurrency };
  ctx.project.offer ??= { currency: quoteCurrency };
  ctx.project.offer.options ??= [defaultOption(ctx.state.terms)];
  if (!legacyCurrencies(ctx.state).length) {
    try {
      convertPricingToUsd(ctx.state, {}, ctx.save);
    } catch (error) {
      ctx.notify(error.message);
    }
  }
}
const tabs = (list, current) =>
  '<nav class="op-tabs" aria-label="View">' +
  Object.entries(list)
    .map(
      ([k, label]) =>
        '<button type="button" data-tab="' +
        k +
        '" aria-current="' +
        String(k === current) +
        '">' +
        esc(label) +
        '</button>',
    )
    .join('') +
  '</nav>';
const mapping = (m, current) =>
  Object.entries(m)
    .map(([v, l]) => opt(v, l, current))
    .join('');
function priceStock(ctx, onSave, row = {}) {
  const optKind = row.kind || 'sheet',
    base = ctx.state.terms;
  dialog(
    row.id ? 'Edit stock item' : 'Add stock item',
    select('kind', 'Stock type', kindsSelect(optKind)) +
      field('name', 'Material / decor', row.material || row.name, 'text', 'required maxlength="120"') +
      numeric('width', 'Width (mm)', row.width ?? 1220, 'min="0.01" step="any" required') +
      numeric('height', 'Length (mm)', row.height ?? 2440, 'min="0.01" step="any" required') +
      numeric('thickness', 'Thickness (mm)', row.thickness ?? 18) +
      numeric('qty', 'Quantity', row.qty ?? 1, 'min="0" max="10000" step="1" required') +
      numeric(
        'price',
        'Unit price (' + base.currency + ')',
        row.price ?? '',
        'min="0" step="0.0001" placeholder="Unpriced"',
      ) +
      field('supplier', 'Supplier', row.supplier) +
      field('brand', 'Brand', row.brand) +
      field('decor', 'Decor reference', row.decor),
    'Save item',
    (d) => {
      const val = {
        ...row,
        id: row.id || uid(),
        kind: d.kind,
        name: d.name.trim(),
        material: d.name.trim(),
        width: +d.width,
        height: +d.height,
        thickness: +d.thickness,
        qty: +d.qty,
        price: d.price === '' ? null : +d.price,
        supplier: d.supplier,
        brand: d.brand,
        decor: d.decor,
      };
      if (!val.name) throw Error('Enter a material or decor name.');
      const at = ctx.state.stock.findIndex((r) => r.id === val.id);
      if (at < 0) ctx.state.stock.push(val);
      else ctx.state.stock[at] = val;
      save(ctx, 'Stock updated.');
      onSave();
    },
  );
}
function configureRule(ctx, render) {
  const r = ctx.state.offcutRule;
  dialog(
    'Offcut retention rules',
    numeric('width', 'Minimum width (mm)', r.width) +
      numeric('length', 'Minimum length (mm)', r.length) +
      numeric('stripWidth', 'Strip minimum width (mm)', r.stripWidth) +
      numeric('stripLength', 'Strip minimum length (mm)', r.stripLength),
    'Save rules',
    (d) => {
      ctx.state.offcutRule = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, +v]));
      save(ctx);
      render();
    },
  );
}
const summary = (ctx, source) => {
  const geometry = buildProject(ctx.project);
  return source === 'design'
    ? { parts: geometry.parts, hardware: geometry.hardware, bought: geometry.bought }
    : { parts: ctx.project.parts || [], hardware: [], bought: [] };
};
function bandTable(ctx) {
  const band = ctx.project.settings?.band || '';
  const allocation = allocateBands(ctx.project.parts || [], ctx.state.stock, 10, band);
  return box(
    'Edge-band allocation',
    '<p class="op-help">Cut-list edges use stock pieces with 10 mm of trim at each end. Choose the default band for edges without a specified material.</p>' +
      '<div class="op-tools">' +
      select(
        'band',
        'Default band',
        opt('', 'Any available band', band) +
          [...new Set(ctx.state.stock.filter((s) => s.kind === 'band').map(materialKey))]
            .map((k) => opt(k, k, band))
            .join(''),
      ) +
      '</div>' +
      table(
        ['Part', 'Edge', 'Finished length', 'Stock piece'],
        [
          ...allocation.assigned.map((a) => [
            esc(a.name),
            a.side,
            fmt(a.length) + ' mm',
            esc(ctx.state.stock.find((s) => s.id === a.stockId)?.name) + ' · ' + a.piece,
          ]),
          ...allocation.missing.map((a) => [
            esc(a.name),
            a.side,
            fmt(a.length) + ' mm',
            '<span class="op-warn">Insufficient stock</span>',
          ]),
        ],
        'The active cut list has no banded edges.',
      ) +
      (allocation.assigned.length
        ? '<p class="op-help">' +
          allocation.pieces
            .filter((p) => p.remaining < p.original)
            .map((p) => esc(p.material) + ' #' + p.piece + ' · ' + fmt(p.remaining) + ' mm left')
            .join(' / ') +
          '</p>'
        : ''),
  );
}
function stockHtml(ctx, u) {
  const stock = ctx.state.stock,
    rule = ctx.state.offcutRule;
  const visible = stock.filter((r) => u.tab === 'all' || r.kind === u.tab);
  return (
    top(
      'Material stock',
      'Sheets, offcuts and edging available to your workshop.',
      action('new-stock', 'Add stock', 'primary'),
    ) +
    tabs({ all: 'All stock', sheet: 'Sheets', offcut: 'Offcuts', band: 'Edge bands' }, u.tab) +
    box(
      'Inventory',
      table(
        ['Material', 'Type', 'Size (mm)', 'Quantity', 'Unit price', ''],
        visible.map((r) => [
          '<b>' +
            esc(r.name) +
            '</b><small>' +
            esc([r.brand, r.decor, r.supplier, r.sourceProject].filter(Boolean).join(' · ')) +
            '</small>',
          esc(kinds[r.kind] || r.kind),
          [r.width, r.height, r.thickness].map((v) => fmt(v)).join(' × '),
          fmt(r.qty, 0),
          r.price == null ? 'Unpriced' : cash(r.price, ctx.state.terms.currency),
          '<div class="op-actions">' +
            button('edit-stock', 'Edit', r.id) +
            button('remove-stock', 'Remove', r.id) +
            '</div>',
        ]),
        'Add material to record quantity and unit price.',
      ),
    ) +
    box(
      'Recover offcuts',
      '<p class="op-help">Save leftovers from ' +
        esc(ctx.project.name) +
        ' that are at least ' +
        fmt(rule.width) +
        ' × ' +
        fmt(rule.length) +
        ' mm, or strips at least ' +
        fmt(rule.stripWidth) +
        ' × ' +
        fmt(rule.stripLength) +
        ' mm.</p>',
      '<div class="op-actions">' +
        button('rules', 'Edit rules') +
        button('recover', 'Save cut-plan leftovers') +
        '</div>',
    ) +
    (u.tab === 'all' || u.tab === 'band' ? bandTable(ctx) : '')
  );
}
function editArticle(ctx, render, row = {}) {
  dialog(
    'Hardware & supplier article',
    field('sku', 'Article code', row.sku, 'text', 'required') +
      field('name', 'Article name', row.name, 'text', 'required') +
      field('supplier', 'Supplier', row.supplier) +
      numeric('packQty', 'Units per pack', row.packQty ?? 1, 'min="0.001" step="any" required') +
      numeric('packPrice', 'Pack price (' + ctx.state.terms.currency + ')', row.packPrice ?? '') +
      numeric('discount', 'Supplier discount (%)', row.discount ?? 0, range) +
      numeric('onHand', 'Units on hand', row.onHand ?? 0) +
      numeric('minimum', 'Minimum stock', row.minimum ?? 0),
    'Save article',
    (d) => {
      const sku = d.sku.trim(),
        name = d.name.trim();
      if (!sku || !name) throw Error('Enter an article code and name.');
      const item = {
        sku,
        name,
        supplier: d.supplier,
        packQty: +d.packQty,
        packPrice: +d.packPrice,
        discount: +d.discount,
        onHand: +d.onHand,
        minimum: +d.minimum,
        date: new Date().toISOString().slice(0, 10),
      };
      const conflict = ctx.state.catalog.find((r) => r.sku.toLowerCase() === sku.toLowerCase());
      if (conflict && conflict !== row) throw Error('This article code already exists.');
      const idx = ctx.state.catalog.indexOf(row);
      if (idx >= 0) ctx.state.catalog[idx] = item;
      else ctx.state.catalog.push(item);
      save(ctx);
      render();
    },
  );
}
function catalogHtml(ctx) {
  const inventory = ctx.state.catalog;
  return box(
    'Articles and supplier prices',
    table(
      ['Article', 'Supplier', 'Pack size', 'Pack price', 'Discount', 'On hand / minimum', ''],
      inventory.map((r) => [
        '<b>' + esc(r.name) + '</b><small>' + esc(r.sku) + '</small>',
        esc(r.supplier),
        fmt(r.packQty),
        cash(r.packPrice, ctx.state.terms.currency),
        fmt(r.discount) + '%',
        '<span class="' +
          (r.onHand < r.minimum ? 'op-warn' : '') +
          '">' +
          fmt(r.onHand) +
          ' / ' +
          fmt(r.minimum) +
          (r.onHand < r.minimum ? ' · Low stock' : '') +
          '</span>',
        button('article', 'Edit', r.sku),
      ]),
      'Add a supplier article or paste a price list to cost fittings by the piece.',
    ),
    '<div class="op-actions">' +
      button('import-prices', 'Paste price list') +
      button('new-article', 'Add article') +
      '</div>',
  );
}
function configureTerms(ctx, render) {
  const t = ctx.state.terms;
  dialog(
    'Workshop prices and terms',
    field('name', 'Workshop name', t.name) +
      field('email', 'Email', t.email, 'email') +
      field('address', 'Address', t.address) +
      field('phone', 'Phone', t.phone) +
      field('quoteCurrency', 'Quote currency', 'US dollar (USD)', 'text', 'readonly') +
      select('language', 'Proposal language', mapping(languages, t.language)) +
      numeric('waste', 'Board waste allowance (%)', t.waste) +
      numeric('markup', 'Default markup (%)', t.markup) +
      numeric('labor', 'Default making & fitting (%)', t.labor) +
      numeric('tax', 'Default tax (%)', t.tax, range) +
      numeric('advance', 'Deposit (%)', t.advance, range) +
      numeric('validDays', 'Offer validity (days)', t.validDays, 'min="0" step="1" required') +
      field('lead', 'Lead time', t.lead) +
      field(
        'logoFile',
        'Workshop logo (PNG, JPEG, WebP)',
        '',
        'file',
        'accept="image/png,image/jpeg,image/webp"',
      ) +
      '<label><input type="checkbox" name="clearLogo">Remove logo</label>' +
      area('terms', 'Terms on customer offers', t.terms),
    'Save settings',
    async (d, form) => {
      const next = { ...t };
      for (const k of ['name', 'email', 'address', 'phone', 'language', 'lead', 'terms'])
        next[k] = d[k].trim();
      next.currency = quoteCurrency;
      for (const k of ['waste', 'markup', 'labor', 'tax', 'advance', 'validDays']) next[k] = +d[k];
      if (d.clearLogo) next.logo = '';
      const file = form.elements.logoFile.files[0];
      if (file) {
        if (file.size > 250000 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
          throw Error('Use a PNG, JPEG or WebP under 250 kB.');
        next.logo = await new Promise((yes, no) => {
          const r = new FileReader();
          r.onload = () => yes(r.result);
          r.onerror = () => no(Error('Could not read logo.'));
          r.readAsDataURL(file);
        });
      }
      ctx.state.terms = next;
      save(ctx);
      render();
    },
  );
}
function editOption(ctx, render, current) {
  const offer = ctx.project.offer,
    o = current || defaultOption(ctx.state.terms, 'Option ' + (offer.options.length + 1));
  if (!current && offer.options.length >= 4) {
    ctx.notify('A proposal supports four options.');
    return;
  }
  dialog(
    current ? 'Edit proposal option' : 'Add proposal option',
    field('name', 'Option name', o.name, 'text', 'required') +
      select(
        'display',
        'Price breakdown',
        mapping(
          { summary: 'Summary', trade: 'By trade', detail: 'Itemized', module: 'By cabinet' },
          o.display,
        ),
      ) +
      select(
        'purchasing',
        'Materials calculated by',
        mapping({ area: 'Cut area & edge length', stock: 'Whole sheets & reels' }, o.purchasing || 'area'),
      ) +
      numeric('markup', 'Markup (%)', o.markup) +
      numeric('labor', 'Making & fitting (%)', o.labor) +
      numeric('tax', 'Tax (%)', o.tax, range) +
      select(
        'discountType',
        'Discount type',
        mapping({ percent: 'Percentage', fixed: 'Fixed amount' }, o.discountType),
      ) +
      numeric('discount', 'Discount', o.discount) +
      area(
        'extras',
        'Extra items · one description | USD amount per line',
        o.extras.map((x) => x.name + ' | ' + x.amount).join('\n'),
        'placeholder="Delivery | 80"',
      ) +
      area('memo', 'Customer note', o.memo),
    'Save option',
    (d) => {
      const extras = d.extras.trim()
        ? d.extras
            .trim()
            .split(/\r?\n/)
            .map((line, i) => {
              const sep = line.lastIndexOf('|'),
                name = line.slice(0, sep).trim(),
                n = line.slice(sep + 1).trim();
              if (sep < 1 || !name || !n || !Number.isFinite(+n) || +n < 0)
                throw Error('Check extra item ' + (i + 1) + '. Use a description, | and amount.');
              return { name, amount: +n };
            })
        : [];
      if (d.discountType === 'percent' && +d.discount > 100)
        throw Error('Percentage discounts must be at most 100%.');
      const next = {
        ...o,
        name: d.name.trim(),
        memo: d.memo,
        extras,
        display: d.display,
        purchasing: d.purchasing,
        discountType: d.discountType,
        markup: +d.markup,
        labor: +d.labor,
        tax: +d.tax,
        discount: +d.discount,
      };
      if (!next.name) throw Error('Enter an option name.');
      if (current) offer.options[offer.options.indexOf(current)] = next;
      else offer.options.push(next);
      save(ctx);
      render();
    },
  );
}
function offerPage(ctx, proposal) {
  const p = ctx.project,
    offer = p.offer;
  return (
    box(
      'Customer offer',
      '<p class="op-help">' +
        esc(offer.client || 'Customer details have not been entered.') +
        '</p>' +
        table(
          ['Option', 'Breakdown', 'Markup', 'Making & fitting', 'Tax', ''],
          offer.options.map((o) => [
            esc(o.name),
            esc(o.display),
            fmt(o.markup) + '%',
            fmt(o.labor) + '%',
            fmt(o.tax) + '%',
            '<div class="op-actions">' +
              button('edit-option', 'Edit', o.id) +
              (offer.options.length > 1 ? button('drop-option', 'Remove', o.id) : '') +
              '</div>',
          ]),
          '',
        ) +
        '<div class="op-actions">' +
        button('client', 'Customer details') +
        (offer.options.length < 4 ? button('new-option', 'Add option') : '') +
        '</div>',
    ) +
    box(
      'Customer preview',
      documentHtml(proposal),
      '<div class="op-actions">' +
        button('print', 'Print / PDF') +
        action('share', 'Create share link', 'primary') +
        '</div>',
    ) +
    (offer.share
      ? box(
          'Shared snapshot',
          '<p><a target="_blank" rel="noreferrer" href="' +
            esc('/?share=' + encodeURIComponent(offer.share.token)) +
            '">Open customer link</a></p>',
          button('revoke', 'Revoke link'),
        )
      : '')
  );
}
function costData(ctx, u) {
  const terms = ctx.state.terms;
  const bom = summary(ctx, ctx.project.costSource || (ctx.project.modules?.length ? 'design' : 'plan'));
  if (u.module && u.tab === 'bill')
    for (const k of ['parts', 'bought', 'hardware']) bom[k] = bom[k].filter((x) => x.moduleId === u.module);
  return costJob({
    ...bom,
    stock: ctx.state.stock,
    catalog: ctx.state.catalog,
    terms,
    settings: ctx.project.settings,
  });
}
function projectProposal(ctx) {
  const p = ctx.project,
    s = ctx.state,
    t = s.terms,
    offer = p.offer;
  const bom = summary(ctx, p.costSource || (p.modules?.length ? 'design' : 'plan'));
  const job = (src, basis) => {
    const base = costJob({ ...src, terms: t, catalog: s.catalog, stock: s.stock, settings: p.settings });
    if (basis !== 'stock') return base;
    const plan = optimize(
      src.parts,
      p.settings,
      s.stock.filter((row) => row.sourceProjectId !== p.id),
    );
    return purchaseCost(base, plan, s.stock);
  };
  const compiled = makeProposal(p.name, { rows: [], missing: [] }, [], offer, t);
  for (const option of offer.options.slice(0, 4)) {
    let cost;
    if (option.display === 'module' && bom.parts.some((r) => r.moduleId)) {
      const groups = (p.modules || []).map((m) => {
        const src = Object.fromEntries(
          Object.entries(bom).map(([k, rows]) => [k, rows.filter((r) => r.moduleId === m.id)]),
        );
        const c = job(src, option.purchasing);
        return {
          category: m.name,
          key: m.id,
          name: m.name,
          total: c.subtotal,
          pending: c.missing.length > 0,
        };
      });
      cost = { rows: groups, missing: groups.filter((r) => r.pending) };
    } else cost = job(bom, option.purchasing);
    const each = makeProposal(
      p.name,
      cost,
      [{ ...option, display: option.display === 'module' ? 'detail' : option.display }],
      offer,
      t,
    );
    compiled.incomplete ||= each.incomplete;
    compiled.options.push(each.options[0]);
  }
  if (p.modules?.length) {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;left:-1100px;top:0;width:720px;height:340px';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    let view;
    try {
      view = createView(canvas, buildProject(p), { photo: true });
      compiled.designImage = canvas.toDataURL('image/jpeg', 0.8);
    } finally {
      view?.dispose();
      canvas.remove();
    }
  }
  return compiled;
}
function costsHtml(ctx, u) {
  const { project, state } = ctx,
    t = state.terms,
    cost = costData(ctx, u),
    o = project.offer;
  const choose = project.costSource || (project.modules?.length ? 'design' : 'plan');
  const tools =
    '<div class="op-tools">' +
    select('source', 'Estimate from', mapping({ design: 'Cabinet design', plan: 'Cut list' }, choose)) +
    (choose === 'design' && u.tab === 'bill'
      ? select(
          'module',
          'Scope',
          opt('', 'Whole project', u.module) +
            (project.modules || []).map((m) => opt(m.id, m.name, u.module)).join(''),
        )
      : '') +
    '</div>';
  let body;
  if (u.tab === 'catalog') body = catalogHtml(ctx);
  else if (u.tab === 'proposal') body = offerPage(ctx, projectProposal(ctx));
  else
    body =
      '<div class="op-statrow">' +
      stat('Priced subtotal', cash(cost.subtotal, t.currency)) +
      stat('Missing prices', cost.missing.length) +
      stat('Waste allowance', fmt(t.waste) + '%') +
      '</div>' +
      box(
        'Bill of materials',
        table(
          ['Description', 'Type', 'Quantity', 'Unit cost', 'Line total'],
          cost.rows.map((r) => [
            esc(r.name),
            esc(r.category),
            fmt(r.quantity, 3) + ' ' + r.unit,
            r.rate == null ? '<span class="op-warn">Price needed</span>' : cash(r.rate, t.currency),
            r.total == null
              ? button('price', 'Add price', String(cost.rows.indexOf(r)))
              : cash(r.total, t.currency),
          ]),
          'Add parts to the cut list or cabinets to the design to build an estimate.',
        ),
        tools,
      );
  return (
    top('Costing & offers', project.name, button('terms', 'Workshop settings'), true) +
    tabs({ bill: 'Job estimate', catalog: 'Supplier catalogue', proposal: 'Customer offer' }, u.tab) +
    body
  );
}
function doProjects(ctx, u) {
  const all = ctx.state.projects || [];
  const deco = (p) => [
    ...new Set(
      [
        ...(p.parts || []).map((x) => x.material),
        ...(p.modules || []).flatMap((x) => [x.material, x.frontMaterial]),
      ].filter(Boolean),
    ),
  ];
  const visible = all.filter(
    (p) =>
      (u.tab === 'all' || (u.tab === 'plan' ? p.parts?.length : p.modules?.length)) &&
      (!u.decor || deco(p).includes(u.decor)) &&
      String(p.name).toLowerCase().includes(u.q.toLowerCase()),
  );
  const content = visible
    .map((p) => {
      const active = p.id === ctx.state.activeId,
        snaps = ctx.state.snapshots[p.id] || [];
      return (
        '<article class="op-card"><header><h2 translate="no">' +
        esc(p.name) +
        '</h2>' +
        (active ? '<small>Current project</small>' : '') +
        '</header>' +
        '<p>' +
        fmt(
          (p.parts || []).reduce((sum, r) => sum + Number(r.qty || 1), 0),
          0,
        ) +
        ' parts · ' +
        fmt(p.modules?.length, 0) +
        ' cabinets</p><small>' +
        esc(deco(p).join(' · ')) +
        '</small>' +
        '<footer>' +
        action('open-plan', 'Cut plan', 'primary', p.id) +
        button('open-design', '3D design', p.id) +
        button('project-menu', 'Manage', p.id) +
        '</footer>' +
        (snaps.length
          ? '<p class="op-help">' +
            snaps.length +
            ' saved revision' +
            (snaps.length === 1 ? '' : 's') +
            '</p>'
          : '') +
        '</article>'
      );
    })
    .join('');
  return (
    top(
      'Project library',
      'Saved cutting plans and furniture designs.',
      button('backup', 'Back up workspace') +
        button('restore-workspace', 'Restore backup') +
        button('import-project', 'Import project') +
        action('new-project', 'New project', 'primary'),
    ) +
    tabs({ all: 'All projects', plan: 'Cut plans', design: '3D designs' }, u.tab) +
    '<div class="op-tools"><input aria-label="Search project names" name="search" type="search" placeholder="Search projects" value="' +
    esc(u.q) +
    '">' +
    '<select name="decor" aria-label="Filter by material">' +
    opt('', 'All materials', u.decor) +
    [...new Set(all.flatMap(deco))]
      .sort()
      .map((s) => opt(s, s, u.decor))
      .join('') +
    '</select></div><div class="op-grid" style="margin-top:18px">' +
    (content || '<p class="op-empty">No matching projects.</p>') +
    '</div>'
  );
}
function baseCopy(project, sourceCurrency) {
  const copy = structuredClone(project);
  if (copy.offer) {
    delete copy.offer.share;
    copy.offer.currency ??= sourceCurrency || unknownCurrency;
  }
  delete copy.serverVersion;
  delete copy.serverId;
  delete copy.remote;
  return copy;
}
function importProject(ctx, file) {
  if (file.size > 5e6) throw Error('Project exports must be under 5 MB.');
  return file.text().then((txt) => {
    const next = decodeProject(txt);
    ctx.state.projects.push(next);
    ctx.selectProject(next.id);
    save(ctx, 'Project imported.');
  });
}
function manage(ctx, p, render) {
  const snapshots = ctx.state.snapshots[p.id] || [];
  const d = dialog(
    'Manage project',
    field('name', 'Project name', p.name, 'text', 'required') +
      '<div class="op-actions op-wide">' +
      button('duplicate', 'Duplicate') +
      button('export', 'Export JSON') +
      button('snapshot', 'Save revision') +
      '</div>' +
      (snapshots.length
        ? '<div class="op-wide">' +
          table(
            ['Saved revision', ''],
            snapshots.map((s) => [
              esc(new Date(s.at).toLocaleString()),
              button('restore', 'Restore as a copy', s.id),
            ]),
            '',
          ) +
          '</div>'
        : '') +
      '<div class="op-wide">' +
      action('delete', 'Delete project', 'danger') +
      '</div>',
    'Save name',
    (v) => {
      if (!v.name.trim()) throw Error('Enter a project name.');
      p.name = v.name.trim();
      save(ctx);
      render();
    },
  );
  d.addEventListener('click', (event) => {
    const b = event.target.closest('[data-action]');
    if (!b) return;
    const what = b.dataset.action;
    if (what === 'export') {
      download(
        (p.name || 'Project') + '.json',
        new Blob(
          [
            JSON.stringify(
              { format: 'cubbie3d-project', version: 1, project: baseCopy(p, ctx.state.terms.currency) },
              null,
              2,
            ),
          ],
          { type: 'application/json' },
        ),
      );
      return;
    }
    if (what === 'duplicate' || what === 'restore') {
      const orig = what === 'duplicate' ? p : snapshots.find((s) => s.id === b.dataset.id)?.project;
      if (!orig) return;
      const copy = {
        ...baseCopy(orig, ctx.state.terms.currency),
        id: uid(),
        name: orig.name + (what === 'duplicate' ? ' copy' : ' restored'),
      };
      ctx.state.projects.push(copy);
      ctx.selectProject(copy.id);
      save(ctx);
      d.close();
      render();
      return;
    }
    if (what === 'snapshot') {
      ctx.state.snapshots[p.id] = [
        { id: uid(), at: new Date().toISOString(), project: baseCopy(p, ctx.state.terms.currency) },
        ...snapshots,
      ].slice(0, 10);
      save(ctx, 'Revision saved.');
      d.close();
      render();
      return;
    }
    if (what === 'delete') {
      if (ctx.state.projects.length <= 1) {
        ctx.notify('Create another project before deleting this one.');
        return;
      }
      if (!confirm('Delete ' + p.name + ' and its local revisions?')) return;
      ctx.state.projects.splice(ctx.state.projects.indexOf(p), 1);
      delete ctx.state.snapshots[p.id];
      if (ctx.state.activeId === p.id) ctx.selectProject(ctx.state.projects[0].id);
      save(ctx);
      d.close();
      render();
    }
  });
}
export function mountOperations(el, ctx, view) {
  styles();
  init(ctx);
  el.innerHTML = '<div class="ops"></div>';
  const root = el.firstElementChild;
  const u = { tab: view === 'costs' ? 'bill' : 'all', q: '', decor: '', module: '' };
  const render = () => {
    const legacy = legacyCurrencies(ctx.state);
    if (view !== 'projects' && legacy.length) {
      root.innerHTML =
        top(view === 'stock' ? 'Material stock' : 'Costing & offers', ctx.project.name, '', true) +
        box(
          'Convert saved prices to US dollars',
          '<p>Your saved prices use ' +
            legacy.map((c) => (c === unknownCurrency ? 'an unrecorded currency' : esc(c))).join(', ') +
            '. Enter the number of US dollars per unit of each original currency. This converts stock prices, supplier prices, fixed discounts and extra charges in your projects and saved revisions.</p>',
          button('convert-usd', 'Convert prices'),
        );
      return;
    }
    root.innerHTML =
      view === 'projects' ? doProjects(ctx, u) : view === 'stock' ? stockHtml(ctx, u) : costsHtml(ctx, u);
  };
  const writeProposal = () => projectProposal(ctx);
  root.oninput = (e) => {
    if (e.target.name === 'search') {
      u.q = e.target.value;
      render();
      const input = root.querySelector('[name=search]');
      input.focus();
      input.setSelectionRange(u.q.length, u.q.length);
    }
  };
  root.onchange = (e) => {
    const { name, value } = e.target;
    if (name === 'decor') u.decor = value;
    if (name === 'module') u.module = value;
    if (name === 'source') {
      ctx.project.costSource = value;
      u.module = '';
      save(ctx);
    }
    if (name === 'band') {
      ctx.project.settings ??= {};
      ctx.project.settings.band = value;
      save(ctx);
    }
    render();
  };
  root.onclick = async (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) {
      u.tab = b.dataset.tab;
      render();
      return;
    }
    const { action: what, id } = b.dataset,
      p = ctx.project,
      s = ctx.state,
      o = p.offer;
    const row = s.stock.find((r) => r.id === id),
      proj = s.projects.find((r) => r.id === id);
    try {
      switch (what) {
        case 'convert-usd': {
          const units = legacyCurrencies(s);
          dialog(
            'Convert prices to USD',
            units
              .map((unit, i) =>
                numeric(
                  'rate' + i,
                  unit === unknownCurrency
                    ? 'USD per unit of the imported price currency'
                    : 'USD per 1 ' + unit,
                  '',
                  'min="0" step="any" required',
                ),
              )
              .join(''),
            'Convert prices',
            (d) => {
              const rates = Object.fromEntries(units.map((unit, i) => [unit, d['rate' + i]]));
              convertPricingToUsd(s, rates, ctx.save);
              render();
            },
          );
          break;
        }
        case 'new-stock':
          priceStock(ctx, render, { kind: kinds[u.tab] ? u.tab : 'sheet' });
          break;
        case 'edit-stock':
          if (row) priceStock(ctx, render, row);
          break;
        case 'remove-stock':
          if (row && confirm('Remove ' + row.name + ' from stock?')) {
            s.stock.splice(s.stock.indexOf(row), 1);
            save(ctx);
            render();
          }
          break;
        case 'rules':
          configureRule(ctx, render);
          break;
        case 'recover': {
          const adds = collectOffcuts(p, ctx.getPlan().sheets, s.offcutRule, s.stock);
          s.stock.push(...adds);
          save(ctx, adds.length ? adds.length + ' offcuts added.' : 'No new offcuts meet these rules.');
          render();
          break;
        }
        case 'terms':
          configureTerms(ctx, render);
          break;
        case 'new-article':
          editArticle(ctx, render);
          break;
        case 'article':
          editArticle(
            ctx,
            render,
            s.catalog.find((r) => r.sku === id),
          );
          break;
        case 'price': {
          const r = costData(ctx, u).rows[Number(id)];
          if (r.category === 'Board' || r.category === 'Band')
            priceStock(ctx, render, {
              kind: r.category === 'Board' ? 'sheet' : 'band',
              name: r.name,
              material: r.name,
              width: r.category === 'Band' ? 22 : p.settings?.width || 1220,
              height: r.category === 'Band' ? 50000 : p.settings?.height || 2440,
              thickness: r.category === 'Band' ? 1 : 18,
            });
          else editArticle(ctx, render, { name: r.name, sku: r.key });
          break;
        }
        case 'import-prices':
          dialog(
            'Paste supplier prices',
            '<p class="op-help op-wide">Paste CSV or spreadsheet cells. Use the required headers sku, name, pack_qty and pack_price. Optional headers include supplier, discount, on_hand and minimum. Matching article codes update existing prices.</p>' +
              area('list', 'Price list (USD)', '', 'required placeholder="sku,name,pack_qty,pack_price"'),
            'Import prices',
            (d) => {
              const imports = parseCatalog(d.list),
                map = new Map(s.catalog.map((a) => [a.sku.toLowerCase(), a]));
              for (const item of imports) map.set(item.sku.toLowerCase(), item);
              s.catalog = [...map.values()];
              save(ctx, imports.length + ' articles imported.');
              render();
            },
          );
          break;
        case 'client':
          dialog(
            'Customer details',
            field('client', 'Customer', o.client) +
              field(
                'issueDate',
                'Issue date',
                o.issueDate || new Date().toISOString().slice(0, 10),
                'date',
                'required',
              ),
            'Save details',
            (d) => {
              Object.assign(o, d);
              save(ctx);
              render();
            },
          );
          break;
        case 'new-option':
          editOption(ctx, render);
          break;
        case 'edit-option':
          editOption(
            ctx,
            render,
            o.options.find((r) => r.id === id),
          );
          break;
        case 'drop-option':
          if (o.options.length > 1 && confirm('Remove this proposal option?')) {
            o.options = o.options.filter((r) => r.id !== id);
            save(ctx);
            render();
          }
          break;
        case 'print':
          printProposal(writeProposal());
          break;
        case 'share': {
          if (o.share) {
            ctx.notify('Revoke the current link before publishing a new snapshot.');
            break;
          }
          b.disabled = true;
          const { requestJSON } = await import('./account.js');
          const shared = await requestJSON('/api/shares', 'POST', {
            kind: 'proposal',
            project: customerSnapshot(p, writeProposal()),
          });
          o.share = { token: shared.token };
          save(ctx, 'Proposal link created.');
          render();
          break;
        }
        case 'revoke': {
          b.disabled = true;
          const { requestJSON } = await import('./account.js');
          try {
            await requestJSON('/api/shares/' + encodeURIComponent(o.share.token), 'DELETE');
          } catch (e) {
            if (!/not found/i.test(e.message)) throw e;
          }
          delete o.share;
          save(ctx, 'Proposal link revoked.');
          render();
          break;
        }
        case 'backup': {
          download(
            'cubbie3d-workspace.json',
            new Blob([JSON.stringify(backupWorkspace(s), null, 2)], { type: 'application/json' }),
          );
          break;
        }
        case 'restore-workspace': {
          readFile(
            '.json,application/json',
            async (file) => {
              if (file.size > 12e6) throw Error('Workspace backups must be under 12 MB.');
              const recovered = decodeWorkspace(await file.text());
              if (
                !confirm(
                  'Replace this browser’s workspace with ' +
                    recovered.projects.length +
                    ' projects and ' +
                    recovered.stock.length +
                    ' stock records from the backup?',
                )
              )
                return;
              Object.assign(s, recovered);
              ctx.selectProject(s.activeId);
              save(ctx, 'Workspace restored.');
              ctx.navigate('projects');
            },
            ctx.notify,
          );
          break;
        }
        case 'new-project':
          dialog(
            'New project',
            field('name', 'Project name', '', 'text', 'required maxlength="120"'),
            'Create project',
            (d) => {
              if (!d.name.trim()) throw Error('Enter a project name.');
              ctx.newProject(d.name.trim());
            },
          );
          break;
        case 'import-project':
          readFile(
            '.json,application/json',
            async (f) => {
              await importProject(ctx, f);
              render();
            },
            ctx.notify,
          );
          break;
        case 'project-menu':
          if (proj) manage(ctx, proj, render);
          break;
        case 'open-plan':
        case 'open-design':
          if (proj) {
            ctx.selectProject(proj.id);
            ctx.navigate(what === 'open-design' ? 'designer' : 'planner');
          }
          break;
      }
    } catch (error) {
      ctx.notify(error.message || String(error));
    } finally {
      b.disabled = false;
    }
  };
  render();
  return () => {
    root.onclick = null;
    root.oninput = null;
    root.onchange = null;
  };
}
