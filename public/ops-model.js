import { cleanMm, fitEpsilon, sameLength } from './measurement.js';
import { quoteCurrency, requireUsd } from './ops-currency.js';
export const standardOffcuts = { width: 150, length: 400, stripWidth: 100, stripLength: 1500 };
export const baseTerms = {
  currency: quoteCurrency,
  language: 'en',
  name: '',
  address: '',
  email: '',
  phone: '',
  logo: '',
  waste: 10,
  markup: 20,
  labor: 15,
  tax: 0,
  advance: 30,
  validDays: 30,
  lead: '',
  terms: '',
};
export { uid } from './ui.js';
import { uid } from './ui.js';
const clean = (value) => String(value ?? '').trim();
const match = (value) => clean(value).toLowerCase();
const finite = (value) => value !== '' && value != null && Number.isFinite(Number(value));
const priced = (value) => finite(value) && Number(value) >= 0;
const amount = (value) => (priced(value) ? Number(value) : 0);
const money = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const qty = (row) => Math.max(0, Math.floor(amount(row.qty ?? row.quantity ?? 1)));
const size = (piece) => [Number(piece.width ?? piece.w), Number(piece.height ?? piece.h)];
export function materialKey(row) {
  return clean(row.material || row.name);
}

export function keepable(piece, rule = standardOffcuts) {
  const [w, h] = size(piece).sort((a, b) => a - b);
  return (
    w > 0 &&
    h > 0 &&
    ((w + fitEpsilon >= rule.width && h + fitEpsilon >= rule.length) ||
      (w + fitEpsilon >= rule.stripWidth && h + fitEpsilon >= rule.stripLength))
  );
}

export function collectOffcuts(project, sheets, rule, stock) {
  const known = new Set(stock.map((item) => item.source).filter(Boolean));
  const additions = [];
  for (const [index, sheet] of sheets.entries()) {
    for (const [n, piece] of (sheet.offcuts || []).entries()) {
      if (!keepable(piece, rule)) continue;
      const [width, height] = size(piece);
      const material = clean(sheet.material || project.settings?.material || 'Board');
      const source = JSON.stringify([
        project.id,
        sheet.id ?? index,
        material,
        piece.x ?? n,
        piece.y ?? 0,
        width,
        height,
      ]);
      if (known.has(source)) continue;
      known.add(source);
      additions.push({
        id: uid(),
        kind: 'offcut',
        name: material,
        material,
        width,
        height,
        thickness: Number(sheet.thickness || project.settings?.thickness || 0),
        qty: 1,
        price: null,
        source,
        sourceProject: project.name,
        sourceProjectId: project.id,
      });
    }
  }
  return additions;
}

export function bandRequirements(parts) {
  const result = [];
  for (const part of parts) {
    for (const [side, edge] of (part.edges || []).entries()) {
      if (!edge) continue;
      const length = side % 2 ? Number(part.height) : Number(part.width);
      if (!(length > 0)) continue;
      const band = typeof edge === 'string' ? edge : part.edgeBands?.[side] || part.band || '';
      for (let copy = 0; copy < qty(part); copy++)
        result.push({ name: part.name, side: ['Top', 'Right', 'Bottom', 'Left'][side], length, band });
    }
  }
  return result;
}

export function allocateBands(parts, stock, trim = 10, defaultBand = '') {
  const pieces = [];
  const reels = stock
    .filter((r) => r.kind === 'band' && Number(r.height) > 0 && qty(r) > 0)
    .map((r) => ({ id: r.id, material: materialKey(r), length: Number(r.height), qty: qty(r), opened: 0 }));
  const edges = bandRequirements(parts).sort((a, b) => b.length - a.length);
  const assigned = [],
    missing = [];
  for (const edge of edges) {
    const length = edge.length + 2 * amount(trim);
    const type = edge.band || defaultBand;
    const fits = (piece) => !type || match(piece.material) === match(type);
    let selected = null;
    for (const piece of pieces) {
      if (
        fits(piece) &&
        piece.remaining + fitEpsilon >= length &&
        (!selected || piece.remaining < selected.remaining)
      )
        selected = piece;
    }
    let fresh = null;
    for (const reel of reels) {
      if (
        reel.opened < reel.qty &&
        reel.length + fitEpsilon >= length &&
        fits(reel) &&
        (!fresh || reel.length < fresh.length)
      )
        fresh = reel;
    }
    if (fresh && (!selected || fresh.length < selected.remaining)) {
      fresh.opened++;
      selected = {
        id: fresh.id,
        material: fresh.material,
        piece: fresh.opened,
        original: fresh.length,
        remaining: fresh.length,
      };
      pieces.push(selected);
    }
    if (!selected) {
      missing.push({ ...edge, band: type });
      continue;
    }
    const remainder = selected.remaining - length;
    selected.remaining = remainder <= fitEpsilon ? 0 : cleanMm(remainder);
    assigned.push({ ...edge, stockId: selected.id, piece: selected.piece, used: length });
  }
  return { assigned, missing, pieces };
}

// Accept supplier spreadsheets with quoted cells, embedded quotes, tabs or CSV.
export function parseCatalog(text) {
  const raw = String(text ?? '')
    .replace(/^\uFEFF/, '')
    .trim();
  if (!raw) throw Error('Paste a header and at least one article.');
  const header = raw.split(/\r?\n/)[0];
  const delimiter = header.includes('\t') ? '\t' : header.includes(';') ? ';' : ',';
  const records = [];
  let row = [],
    token = '',
    quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"') {
      if (quoted && raw[i + 1] === '"') {
        token += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === delimiter) {
      row.push(token.trim());
      token = '';
    } else if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && raw[i + 1] === '\n') i++;
      row.push(token.trim());
      if (row.some(Boolean)) records.push(row);
      token = '';
      row = [];
    } else token += c;
  }
  if (quoted) throw Error('A quoted cell is missing its closing quote.');
  row.push(token.trim());
  if (row.some(Boolean)) records.push(row);
  const names = records.shift()?.map((h) => match(h).replaceAll(' ', '_')) || [];
  for (const required of ['sku', 'name', 'pack_qty', 'pack_price'])
    if (!names.includes(required)) throw Error('Missing column ' + required + '.');
  if (!records.length) throw Error('Add at least one article under the header.');
  return records.map((cells, index) => {
    const get = (key) => cells[names.indexOf(key)] || '';
    const numeric = (key, def) => {
      const field = get(key);
      return field === '' ? def : Number(field.replace(',', '.'));
    };
    const sku = get('sku'),
      name = get('name'),
      packQty = numeric('pack_qty', NaN),
      packPrice = numeric('pack_price', NaN),
      discount = numeric('discount', 0),
      onHand = numeric('on_hand', 0),
      minimum = numeric('minimum', 0);
    if (
      !sku ||
      !name ||
      !(packQty > 0) ||
      ![packQty, packPrice, discount, onHand, minimum].every((n) => Number.isFinite(n) && n >= 0) ||
      discount > 100
    )
      throw Error('Check the name, SKU and numeric fields on row ' + (index + 2) + '.');
    return {
      sku,
      name,
      supplier: get('supplier'),
      packQty,
      packPrice,
      discount,
      onHand,
      minimum,
      date: new Date().toISOString().slice(0, 10),
    };
  });
}

const comparable = (a, b) => match(a) === match(b);
export function costJob({
  parts = [],
  hardware = [],
  bought = [],
  stock = [],
  catalog = [],
  terms = {},
  settings = {},
}) {
  requireUsd(terms.currency);
  const rows = [];
  const add = (category, name, quantity, unit, rate, key = name) => {
    if (!(quantity > 0)) return;
    const last = rows.find(
      (r) => r.category === category && r.key === key && r.unit === unit && r.rate === rate,
    );
    if (last) last.quantity += quantity;
    else rows.push({ category, name, key, quantity, unit, rate });
  };
  const sheetRate = (material, thickness) => {
    const sheet = stock.find(
      (s) =>
        s.kind === 'sheet' &&
        comparable(materialKey(s), material) &&
        (!thickness || sameLength(s.thickness, thickness)) &&
        priced(s.price) &&
        s.width > 0 &&
        s.height > 0,
    );
    return sheet ? Number(sheet.price) / ((sheet.width * sheet.height) / 1e6) : null;
  };
  const bandRate = (material) => {
    const band = stock.find(
      (s) =>
        s.kind === 'band' &&
        (!material || comparable(materialKey(s), material)) &&
        priced(s.price) &&
        s.height > 0,
    );
    return band ? Number(band.price) / (band.height / 1000) : null;
  };
  const article = (sku, name) =>
    catalog.find((a) => comparable(a.sku, sku)) || catalog.find((a) => comparable(a.name, name));
  const unitRate = (a) =>
    a && a.packQty > 0 && priced(a.packPrice)
      ? (a.packPrice / a.packQty) * (1 - amount(a.discount) / 100)
      : null;
  const waste = 1 + amount(terms.waste) / 100;
  for (const part of parts) {
    const material = clean(part.material || settings.material || 'Board');
    const area = (Number(part.width) * Number(part.height) * qty(part)) / 1e6;
    add('Board', material, area * waste, 'm²', sheetRate(material, part.thickness));
    if (part.paint || part.sheen || part.ral) {
      const name = clean(part.sheen || part.paint?.sheen || 'Paint');
      add('Finish', name, area, 'm²', unitRate(article('paint:' + name, name)));
    }
    for (const [i, edge] of (part.edges || []).entries()) {
      if (!edge) continue;
      const band = clean(
        typeof edge === 'string' ? edge : part.edgeBands?.[i] || part.band || settings.band || '',
      );
      add(
        'Band',
        band || 'Edge band',
        (Number(i % 2 ? part.height : part.width) * qty(part)) / 1000,
        'm',
        bandRate(band),
      );
    }
  }
  for (const item of [...hardware, ...bought]) {
    const a = article(item.sku || item.id, item.name);
    add(
      bought.includes(item) ? 'Purchased' : 'Hardware',
      item.name,
      qty(item),
      'ea',
      unitRate(a),
      item.sku || item.name,
    );
  }
  for (const row of rows) row.total = row.rate == null ? null : money(row.rate * row.quantity);
  return {
    currency: quoteCurrency,
    rows,
    subtotal: money(rows.reduce((s, r) => s + (r.total ?? 0), 0)),
    missing: rows.filter((r) => r.total == null),
  };
}

export function defaultOption(terms, name = 'Standard') {
  return {
    id: uid(),
    name,
    markup: Number(terms.markup),
    labor: Number(terms.labor),
    tax: Number(terms.tax),
    discount: 0,
    discountType: 'percent',
    display: 'summary',
    extras: [],
    memo: '',
  };
}

export function makeProposal(name, cost, options, settings = {}, terms = {}) {
  requireUsd(cost.currency);
  requireUsd(terms.currency);
  requireUsd(settings.currency);
  terms = { ...baseTerms, ...terms };
  const issuer = Object.fromEntries(
    ['name', 'address', 'email', 'phone', 'logo'].map((key) => [key, clean(terms[key])]),
  );
  return {
    name: clean(name) || 'Project',
    issuer,
    currency: quoteCurrency,
    language: terms.language,
    client: clean(settings.client),
    issueDate: settings.issueDate || new Date().toISOString().slice(0, 10),
    terms: clean(terms.terms),
    lead: clean(terms.lead),
    validDays: amount(terms.validDays),
    advance: amount(terms.advance),
    incomplete: !!cost.missing.length,
    options: options.slice(0, 4).map((o) => {
      const factor = 1 + amount(o.markup) / 100,
        lines = [];
      for (const r of cost.rows) {
        const label =
          o.display === 'detail' ? r.name : o.display === 'trade' ? r.category : 'Materials & fittings';
        let line = lines.find((l) => l.name === label);
        if (!line) {
          line = { name: label, amount: 0, pending: false };
          lines.push(line);
        }
        line.amount += money((r.total ?? 0) * factor);
        if (r.total == null || r.pending) line.pending = true;
      }
      const goods = money(lines.reduce((sum, l) => sum + l.amount, 0));
      const labor = money((goods * amount(o.labor)) / 100);
      if (labor) lines.push({ name: 'Making & installation', amount: labor });
      for (const extra of o.extras || [])
        if (clean(extra.name)) lines.push({ name: clean(extra.name), amount: money(amount(extra.amount)) });
      const subtotal = money(lines.reduce((s, l) => s + l.amount, 0));
      const discount = money(
        Math.min(
          subtotal,
          o.discountType === 'fixed' ? amount(o.discount) : (subtotal * amount(o.discount)) / 100,
        ),
      );
      const tax = money(((subtotal - discount) * amount(o.tax)) / 100);
      const total = money(subtotal - discount + tax),
        deposit = money((total * Math.min(100, amount(terms.advance))) / 100);
      return {
        name: clean(o.name) || 'Option',
        lines: lines.map((l) => ({ ...l, amount: money(l.amount) })),
        subtotal,
        discount,
        tax,
        total,
        deposit,
        balance: money(total - deposit),
        memo: clean(o.memo),
      };
    }),
  };
}

// A purchasing estimate uses the optimizer's actual sheet dimensions and full rolls.
export function purchaseCost(base, plan, stock) {
  requireUsd(base.currency);
  const rows = base.rows.filter((r) => !['Board', 'Band'].includes(r.category)).map((r) => ({ ...r }));
  for (const sheet of plan.sheets) {
    const name = sheet.material,
      w = sheet.width,
      h = sheet.height;
    const entry =
      stock.find((s) => sheet.stockId && s.id === sheet.stockId && priced(s.price)) ||
      stock.find(
        (s) =>
          s.kind === 'sheet' &&
          comparable(materialKey(s), name) &&
          (!sheet.thickness || sameLength(s.thickness, sheet.thickness)) &&
          sameLength(s.width, w) &&
          sameLength(s.height, h) &&
          priced(s.price),
      );
    const label = name + ' · ' + cleanMm(Number(w)) + ' × ' + cleanMm(Number(h)) + ' mm';
    const existing = rows.find(
      (r) => r.category === 'Board' && r.key === label && r.rate === (entry?.price ?? null),
    );
    if (existing) existing.quantity++;
    else
      rows.push({
        key: label,
        name: label,
        category: 'Board',
        quantity: 1,
        unit: 'sheet',
        rate: entry?.price ?? null,
      });
  }
  for (const material of new Set(
    [...(plan.unplaced || []), ...(plan.invalid || [])].map((p) => p.material || 'Board'),
  )) {
    rows.push({
      key: material + ' unplaced',
      name: material + ' · unplaced parts',
      category: 'Board',
      quantity: 1,
      unit: 'lot',
      rate: null,
    });
  }
  for (const row of base.rows.filter((r) => r.category === 'Band')) {
    const band = stock.find(
      (s) =>
        s.kind === 'band' &&
        (row.name === 'Edge band' || comparable(materialKey(s), row.name)) &&
        s.height > 0 &&
        priced(s.price),
    );
    rows.push({
      ...row,
      quantity: band ? Math.ceil(Math.max(0, row.quantity * 1000 - fitEpsilon) / band.height) : 1,
      unit: 'reel',
      rate: band?.price ?? null,
    });
  }
  for (const r of rows) r.total = r.rate == null ? null : money(r.quantity * r.rate);
  return {
    currency: quoteCurrency,
    rows,
    subtotal: money(rows.reduce((n, r) => n + (r.total ?? 0), 0)),
    missing: rows.filter((r) => r.total == null),
  };
}
