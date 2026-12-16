import { prepareShopPacket } from './shop-packet.js';
import { allocateBands, materialKey } from './ops-model.js';
import { materialLibrary } from './materials-model.js';
import { fitEpsilon, sameLength } from './measurement.js';
import { quoteCurrency, workspacePriceCurrency } from './ops-currency.js';

const normalized = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();
const matches = (a, b) => normalized(a) === normalized(b);
const priced = (n) => n != null && n !== '' && Number.isFinite(Number(n)) && Number(n) >= 0;
const money = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function productUrl(value) {
  if (typeof value !== 'string' || value.length > 1600) return '';
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // A pasted address must be a complete web URL.
  }
  return '';
}

export function checkedBuyingPlan(value) {
  if (
    !value ||
    typeof value.area !== 'string' ||
    value.area.length > 90 ||
    !Array.isArray(value.quotes) ||
    value.quotes.length > 750
  )
    throw Error('Invalid material buying plan.');
  const ids = new Set();
  const quotes = value.quotes.map((q) => {
    if (
      !q ||
      typeof q.key !== 'string' ||
      !q.key ||
      q.key.length > 512 ||
      ids.has(q.key) ||
      typeof q.supplier !== 'string' ||
      !q.supplier.trim() ||
      q.supplier.length > 120 ||
      typeof q.packQty !== 'number' ||
      !Number.isFinite(q.packQty) ||
      q.packQty < 0.01 ||
      q.packQty > 100000 ||
      typeof q.price !== 'number' ||
      !priced(q.price) ||
      q.price > 1e9 ||
      typeof q.url !== 'string' ||
      (q.url && !productUrl(q.url)) ||
      typeof q.checkedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(q.checkedAt)
    )
      throw Error('Invalid or duplicate local price quote.');
    ids.add(q.key);
    return {
      key: q.key,
      supplier: q.supplier.trim(),
      packQty: q.packQty,
      price: q.price,
      url: productUrl(q.url),
      checkedAt: q.checkedAt,
    };
  });
  return { area: value.area.trim(), quotes };
}

function packCount(row, quote) {
  if (row.unit !== 'ft') return Math.ceil(row.quantity / quote.packQty);
  const length = quote.packQty * 304.8,
    remaining = [];
  for (const cut of [...row.edging].sort((a, b) => b - a)) {
    if (cut > length + fitEpsilon) return null;
    const at = remaining.findIndex((n) => n + fitEpsilon >= cut);
    if (at === -1) remaining.push(length - cut);
    else remaining[at] -= cut;
  }
  return remaining.length;
}

const stockQuote = (supplier, packQty, price) => ({
  supplier: supplier || 'Workshop price',
  packQty,
  price: Number(price),
  source: 'Saved price',
  url: '',
  checkedAt: '',
});

export function buildBuyingList(project, workspace = {}) {
  const stock = (workspace.stock ?? []).filter(
    (row) => !row.sourceProjectId || row.sourceProjectId !== project.id,
  );
  // Price the job even if the operator limited their actual cut plan to currently available stock.
  const { design, rows, plan } = prepareShopPacket(
    { ...project, settings: { ...project.settings, useStock: false, useOwnedSheets: true } },
    stock,
  );
  const allowSavedPrices = workspacePriceCurrency(workspace) === quoteCurrency;
  const quotes = new Map((project.buyingPlan?.quotes ?? []).map((quote) => [quote.key, quote]));
  const items = new Map();
  const obtain = (type, key, name, unit) => {
    if (!items.has(key)) items.set(key, { type, key, name, unit, quantity: 0, have: 0 });
    return items.get(key);
  };
  const sameBlank = (s, name, width, height, thickness) =>
    matches(materialKey(s), name) &&
    sameLength(s.width, width) &&
    sameLength(s.height, height) &&
    (!thickness || sameLength(s.thickness, thickness));
  for (const sheet of plan.sheets) {
    if (sheet.stockKind === 'offcut') continue;
    const { material, width, height, thickness } = sheet;
    const key = JSON.stringify(['sheet', normalized(material), width, height, thickness]);
    const row = obtain('Sheet stock', key, material, 'sheet');
    Object.assign(row, { width, height, thickness });
    const candidates = stock.filter(
      (v) => v.kind === 'sheet' && sameBlank(v, material, width, height, thickness),
    );
    if (sheet.stockKind === 'sheet') row.have++;
    else row.quantity++;
    if (allowSavedPrices && !row.savedQuote) {
      const match =
        candidates.find((v) => priced(v.price)) ??
        materialLibrary(workspace).find(
          (v) => priced(v.price) && sameBlank(v, material, width, height, thickness),
        );
      if (match) row.savedQuote = stockQuote(match.supplier, 1, match.price);
    }
  }
  const band = allocateBands(rows, stock, 10, project.settings?.band ?? '');
  for (const edge of [...band.assigned, ...band.missing]) {
    const name = edge.band || 'Edge banding';
    const row = obtain('Edging', JSON.stringify(['band', normalized(name)]), name, 'ft');
    row.edging ??= [];
    if (edge.stockId) row.have += edge.used / 304.8;
    else {
      row.edging.push(edge.length + 20);
      row.quantity += (edge.length + 20) / 304.8;
    }
    if (allowSavedPrices && !row.savedQuote) {
      const roll = stock.find(
        (v) => v.kind === 'band' && matches(materialKey(v), name) && v.height > 0 && priced(v.price),
      );
      if (roll) row.savedQuote = stockQuote(roll.supplier, roll.height / 304.8, roll.price);
    }
  }
  const catalog = workspace.catalog ?? [];
  const fittings = new Map();
  for (const source of [...design.hardware, ...design.bought]) {
    const type = source.category ? 'Purchased item' : 'Hardware';
    const key = JSON.stringify([type, source.sku || normalized(source.name)]);
    const article =
      (source.sku ? catalog.find((v) => matches(v.sku, source.sku)) : undefined) ??
      catalog.find((v) => matches(v.name, source.name));
    const group = article ?? key;
    if (!fittings.has(group)) fittings.set(group, { row: obtain(type, key, source.name, 'ea'), article });
    fittings.get(group).row.quantity += source.qty;
  }
  for (const { row, article } of fittings.values()) {
    if (!article) continue;
    row.have = Math.min(row.quantity, priced(article.onHand) ? Math.floor(Number(article.onHand)) : 0);
    row.quantity -= row.have;
    if (allowSavedPrices && priced(article.packPrice) && article.packQty > 0)
      row.savedQuote = stockQuote(
        article.supplier,
        Number(article.packQty),
        Number(article.packPrice) * (1 - Number(article.discount ?? 0) / 100),
      );
  }
  const list = [...items.values()].map((row) => {
    const verified = quotes.get(row.key);
    const quote = verified ? { ...verified, source: 'Local quote' } : (row.savedQuote ?? null);
    const packs = row.quantity <= 0 ? 0 : quote ? packCount(row, quote) : null;
    return {
      ...row,
      quote,
      packs,
      total: packs ? money(packs * quote.price) : packs,
      shortPack: Boolean(quote && packs == null && row.quantity > 0),
    };
  });
  const unresolved = [...new Set([...plan.unplaced, ...plan.invalid].map((row) => row.name))];
  return {
    currency: quoteCurrency,
    rows: list,
    offcutsUsed: plan.offcutsUsed,
    unresolved,
    missing: list.filter((row) => row.quantity > 0 && row.total == null).length,
    subtotal: money(list.reduce((sum, row) => sum + (row.total ?? 0), 0)),
  };
}

export function localSearchLinks(row, area) {
  const inches = (mm) => {
    const value = mm / 25.4,
      nearest = Math.round(value * 8) / 8;
    return Number((Math.abs(value - nearest) < 0.075 ? nearest : value).toFixed(3)) + ' in';
  };
  const details = row.width
    ? [row.thickness && inches(row.thickness), inches(row.width) + ' × ' + inches(row.height)]
        .filter(Boolean)
        .join(' ')
    : '';
  const query = [row.name, details, area].filter(Boolean).join(' ');
  const shopType =
    row.type === 'Sheet stock'
      ? 'sheet goods and hardwood supplier'
      : row.type === 'Edging' || row.type === 'Hardware'
        ? 'cabinet hardware and woodworking supplier'
        : 'cabinet and kitchen material supplier';
  const prices = new URL('https://www.google.com/search');
  prices.searchParams.set('q', query + ' price');
  const nearby = new URL('https://www.google.com/maps/search/');
  nearby.searchParams.set('api', '1');
  nearby.searchParams.set('query', [shopType, area].filter(Boolean).join(' '));
  return { prices: prices.href, nearby: nearby.href };
}
