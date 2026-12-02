import { buildBuyingList, checkedBuyingPlan, localSearchLinks, productUrl } from './shopping-list.js';
import { printSheet } from './designer/documents.js';
import { esc, formDialog } from './ui.js';
import { formatLength, lengthWithUnit } from './units.js';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const quantity = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const count = (value, unit) => quantity.format(value) + ' ' + unit;
const spec = (row) =>
  row.width
    ? formatLength(row.width) +
      ' × ' +
      lengthWithUnit(row.height) +
      (row.thickness ? ' · ' + lengthWithUnit(row.thickness) + ' thick' : '')
    : '';
const label = (row) => row.name + (spec(row) ? ' · ' + spec(row) : '');

function renderRows(list, area, interactive) {
  return (
    '<div class="scroll"><table><thead><tr><th>Material or fitting</th><th>From stock</th><th>To buy</th><th>Price source</th><th>USD</th>' +
    (interactive ? '<th>Find and price</th>' : '') +
    '</tr></thead><tbody>' +
    list.rows
      .map((row, i) => {
        const links = interactive && row.quantity > 0 ? localSearchLinks(row, area) : null;
        const source = row.quote;
        const sourceUrl = productUrl(source?.url);
        const sourceLabel = sourceUrl
          ? '<a href="' +
            esc(sourceUrl) +
            '" target="_blank" rel="noopener noreferrer">' +
            esc(source.supplier) +
            '</a>'
          : esc(source?.supplier || '');
        const price =
          row.quantity <= 0
            ? 'On hand'
            : row.shortPack
              ? 'Reel too short for a continuous edge'
              : source
                ? sourceLabel +
                  '<small>' +
                  esc([source.source, source.checkedAt].filter(Boolean).join(' · ')) +
                  '<br>' +
                  usd.format(source.price) +
                  ' per pack · ' +
                  count(source.packQty, row.unit) +
                  '/pack</small>'
                : 'Quote needed';
        return (
          '<tr><td><strong>' +
          esc(row.name) +
          '</strong><small>' +
          esc(row.type + (spec(row) ? ' · ' + spec(row) : '')) +
          '</small></td><td>' +
          (row.have ? count(row.have, row.unit) : '—') +
          '</td><td>' +
          (row.quantity > 0
            ? count(row.quantity, row.unit) +
              (row.packs == null
                ? ''
                : '<small>' + row.packs + ' ' + (row.packs === 1 ? 'pack' : 'packs') + '</small>')
            : '—') +
          '</td><td>' +
          price +
          '</td><td>' +
          (row.quantity <= 0 ? '—' : row.total == null ? 'Pending' : usd.format(row.total)) +
          '</td>' +
          (interactive
            ? '<td>' +
              (links
                ? '<a href="' +
                  esc(links.prices) +
                  '" target="_blank" rel="noopener noreferrer">Search prices</a><br>' +
                  '<a href="' +
                  esc(links.nearby) +
                  '" target="_blank" rel="noopener noreferrer">Nearby suppliers</a><br>' +
                  '<button type="button" data-buy-quote="' +
                  i +
                  '">' +
                  (source?.source === 'Local quote' ? 'Edit quote' : 'Enter quote') +
                  '</button>'
                : '') +
              '</td>'
            : '') +
          '</tr>'
        );
      })
      .join('') +
    '</tbody></table></div>'
  );
}

const summary = (list) =>
  '<div class="buy-summary"><strong>' +
  usd.format(list.subtotal) +
  '</strong> ' +
  (list.missing || list.unresolved.length ? 'Priced subtotal' : 'Estimated material total') +
  '<span>' +
  list.missing +
  ' ' +
  (list.missing === 1 ? 'line needs a quote' : 'lines need quotes') +
  ' · ' +
  list.offcutsUsed +
  ' ' +
  (list.offcutsUsed === 1 ? 'offcut reused' : 'offcuts reused') +
  '</span></div>';
const scopeNote = 'Materials and fittings only. Add tax, delivery, and consumables separately.';
export function mountBuyingPanel(host, ctx) {
  const project = ctx.project;
  function commit(plan) {
    const previous = project.buyingPlan;
    project.buyingPlan = checkedBuyingPlan(plan);
    if (ctx.save() !== false) {
      refresh();
      return true;
    }
    if (previous) project.buyingPlan = previous;
    else delete project.buyingPlan;
    return false;
  }
  function refresh() {
    const area = project.buyingPlan?.area ?? '';
    const list = buildBuyingList(project, ctx.state);
    const issues = list.unresolved.length
      ? '<p class="warning">Resolve unplaced cut parts before relying on the sheet total: ' +
        esc(list.unresolved.join(', ')) +
        '</p>'
      : '';
    host.innerHTML =
      '<section class="panel ai-card buying-panel"><header><h2>Material buying list</h2>' +
      '<form class="buy-location"><label>City or ZIP for supplier searches<input name="area" value="' +
      esc(area) +
      '" maxlength="90" placeholder="City, state or ZIP" autocomplete="postal-code"></label><button type="submit">Set search area</button></form></header>' +
      (list.rows.length
        ? summary(list) +
          issues +
          '<p>' +
          scopeNote +
          '</p>' +
          renderRows(list, area, true) +
          '<div class="actions"><button type="button" data-buy-print>Print buying list</button></div>'
        : '<p>Add a design or cut-list parts to calculate material requirements.</p>') +
      '<p>Search links open Google Search or Maps using the item or supplier type and the city or ZIP you enter. Save a verified price to include it in the estimate.</p></section>';
    host.querySelector('.buy-location').onsubmit = (event) => {
      event.preventDefault();
      const found = new FormData(event.target).get('area').trim();
      commit({ quotes: project.buyingPlan?.quotes ?? [], area: found });
    };
    for (const button of host.querySelectorAll('[data-buy-quote]'))
      button.onclick = () => {
        const row = list.rows[Number(button.dataset.buyQuote)];
        const prior = row.quote?.source === 'Local quote' ? row.quote : null;
        const today = new Date(),
          zoneOffset = today.getTimezoneOffset() * 60000;
        const localDate = new Date(today.getTime() - zoneOffset).toISOString().slice(0, 10);
        formDialog(
          'Quote for ' + row.name,
          '<p>' +
            esc(label(row)) +
            '</p><label>Supplier<input name="supplier" required maxlength="120" value="' +
            esc(prior?.supplier ?? '') +
            '"></label>' +
            '<label>Quantity in one pack (' +
            row.unit +
            ')<input name="packQty" type="number" min="' +
            (row.unit === 'ft' ? '0.01' : '1') +
            '" max="100000" step="' +
            (row.unit === 'ft' ? '0.01' : '1') +
            '" required value="' +
            (prior?.packQty ?? 1) +
            '"></label>' +
            '<label>Price per pack (USD)<input name="price" type="number" required min="0" max="1000000000" step="0.01" value="' +
            (prior?.price ?? '') +
            '"></label><label>Product page (optional)<input name="url" type="url" maxlength="1600" value="' +
            esc(prior?.url ?? '') +
            '"></label>' +
            '<label>Date checked<input name="checkedAt" type="date" required value="' +
            localDate +
            '"></label>',
          (fields) => {
            try {
              const quotes = (project.buyingPlan?.quotes ?? []).filter((q) => q.key !== row.key);
              quotes.push({
                key: row.key,
                supplier: fields.get('supplier'),
                packQty: Number(fields.get('packQty')),
                price: Number(fields.get('price')),
                url: fields.get('url').trim(),
                checkedAt: fields.get('checkedAt'),
              });
              return commit({ area: project.buyingPlan?.area ?? '', quotes });
            } catch (error) {
              ctx.notify(error.message);
              return false;
            }
          },
          'Save quote',
        );
      };
    const print = host.querySelector('[data-buy-print]');
    if (print)
      print.onclick = () => {
        try {
          printSheet(
            'Material buying list',
            '<article><h1>' +
              esc(project.name) +
              '</h1><h2>Material buying list</h2>' +
              summary(list) +
              issues +
              '<p>' +
              scopeNote +
              '</p>' +
              renderRows(list, area, false) +
              '</article>',
          );
        } catch (error) {
          ctx.notify(error.message);
        }
      };
  }
  refresh();
}
