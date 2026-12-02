import { esc, cash, action, styles } from './ops-ui.js';

const translations = {
  en: [
    'Proposal',
    'Prepared for',
    'Issued',
    'Description',
    'Amount',
    'Subtotal',
    'Discount',
    'Tax',
    'Total',
    'Deposit',
    'Balance',
    'Terms',
    'Lead time',
    'Validity (days)',
    'Prices pending',
    'Print / save PDF',
    'Making & installation',
    'Materials & fittings',
  ],
  de: [
    'Angebot',
    'Für',
    'Erstellt',
    'Beschreibung',
    'Betrag',
    'Zwischensumme',
    'Rabatt',
    'Steuer',
    'Gesamt',
    'Anzahlung',
    'Restbetrag',
    'Bedingungen',
    'Lieferzeit',
    'Gültigkeit (Tage)',
    'Preise ausstehend',
    'Drucken / PDF',
    'Fertigung und Montage',
    'Material und Beschläge',
  ],
  es: [
    'Presupuesto',
    'Para',
    'Fecha',
    'Descripción',
    'Importe',
    'Subtotal',
    'Descuento',
    'Impuesto',
    'Total',
    'Anticipo',
    'Saldo',
    'Condiciones',
    'Plazo',
    'Validez (días)',
    'Precios pendientes',
    'Imprimir / PDF',
    'Fabricación e instalación',
    'Materiales y herrajes',
  ],
  pt: [
    'Proposta',
    'Para',
    'Data',
    'Descrição',
    'Valor',
    'Subtotal',
    'Desconto',
    'Imposto',
    'Total',
    'Adiantamento',
    'Saldo',
    'Condições',
    'Prazo',
    'Validade (dias)',
    'Preços pendentes',
    'Imprimir / PDF',
    'Fabrico e instalação',
    'Materiais e ferragens',
  ],
  pl: [
    'Oferta',
    'Klient',
    'Data',
    'Opis',
    'Kwota',
    'Suma częściowa',
    'Rabat',
    'Podatek',
    'Razem',
    'Zaliczka',
    'Saldo',
    'Warunki',
    'Termin',
    'Ważność (dni)',
    'Brakujące ceny',
    'Drukuj / PDF',
    'Produkcja i montaż',
    'Materiały i okucia',
  ],
  ru: [
    'Предложение',
    'Заказчик',
    'Дата',
    'Описание',
    'Сумма',
    'Подытог',
    'Скидка',
    'Налог',
    'Итого',
    'Аванс',
    'Остаток',
    'Условия',
    'Срок',
    'Действует (дней)',
    'Цены уточняются',
    'Печать / PDF',
    'Изготовление и монтаж',
    'Материалы и фурнитура',
  ],
};
export const languages = {
  en: 'English',
  de: 'Deutsch',
  es: 'Español',
  pt: 'Português',
  pl: 'Polski',
  ru: 'Русский',
};
function logo(value) {
  return /^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/=]+$/i.test(value || '')
    ? '<img alt="" src="' + value + '">'
    : '';
}
export function documentHtml(proposal) {
  const t = translations[proposal.language] || translations.en,
    issuer = proposal.issuer || {};
  // Announced offers from the first release used euros when the stored currency was omitted.
  const price = (n) => cash(n, proposal.currency || 'EUR', proposal.language);
  return (
    '<article class="op-proposal" translate="no"><div class="op-doc-head"><div><h2>' +
    esc(t[0]) +
    ' · ' +
    esc(proposal.name) +
    '</h2><p>' +
    esc(t[1]) +
    ' ' +
    esc(proposal.client || '—') +
    ' · ' +
    esc(t[2]) +
    ' ' +
    esc(proposal.issueDate) +
    '</p></div>' +
    logo(issuer.logo) +
    '</div>' +
    (issuer.name ? '<h3>' + esc(issuer.name) + '</h3>' : '') +
    '<p class="op-wrap">' +
    esc([issuer.address, issuer.email, issuer.phone].filter(Boolean).join(' · ')) +
    '</p>' +
    (/^data:image\/jpeg;base64,[a-z\d+/=]+$/i.test(proposal.designImage || '')
      ? '<img class="op-design-photo" alt="Cabinet design" src="' + proposal.designImage + '">'
      : '') +
    (proposal.incomplete ? '<p class="op-warn">' + t[14] + '</p>' : '') +
    (proposal.options || [])
      .map((option) => {
        const totalRow = (title, value) =>
          '<tr><th>' + esc(title) + '</th><td class="op-num">' + price(value) + '</td></tr>';
        return (
          '<section class="op-box op-doc"><h3>' +
          esc(option.name) +
          '</h3><table><thead><tr><th>' +
          t[3] +
          '</th><th class="op-num">' +
          t[4] +
          '</th></tr></thead><tbody>' +
          option.lines
            .map(
              (l) =>
                '<tr><td>' +
                esc(
                  l.name === 'Making & installation'
                    ? t[16]
                    : l.name === 'Materials & fittings'
                      ? t[17]
                      : l.name,
                ) +
                '</td><td class="op-num">' +
                price(l.amount) +
                (l.pending ? ' *' : '') +
                '</td></tr>',
            )
            .join('') +
          totalRow(t[5], option.subtotal) +
          totalRow(t[6], -option.discount) +
          totalRow(t[7], option.tax) +
          totalRow(t[8], option.total) +
          totalRow(t[9], option.deposit) +
          totalRow(t[10], option.balance) +
          '</tbody></table><p class="op-wrap">' +
          esc(option.memo) +
          '</p></section>'
        );
      })
      .join('') +
    '<h3>' +
    t[11] +
    '</h3><p>' +
    t[13] +
    ' · ' +
    esc(proposal.validDays) +
    (proposal.lead ? ' · ' + t[12] + ' · ' + esc(proposal.lead) : '') +
    '</p><p class="op-wrap">' +
    esc(proposal.terms) +
    '</p></article>'
  );
}
export function printProposal(p) {
  const frame = document.createElement('iframe');
  frame.setAttribute('title', 'Proposal print preview');
  frame.style.cssText = 'position:fixed;bottom:0;right:0;width:1px;height:1px;opacity:0;border:0';
  frame.onload = () => {
    const w = frame.contentWindow;
    w.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 1000), { once: true });
    w.focus();
    w.print();
  };
  frame.srcdoc =
    '<!doctype html><html lang="' +
    esc(p.language) +
    '"><meta charset="utf-8"><title>' +
    esc(p.name) +
    '</title><link rel="stylesheet" href="' +
    esc(new URL('./ops.css', import.meta.url)) +
    '"><main class="op-share">' +
    documentHtml(p) +
    '</main></html>';
  document.body.append(frame);
}
export function customerSnapshot(project, proposal) {
  // Only share constructor fields read by the geometry model.
  const keys =
    'id type name width height depth doors drawers shelves x y z angle thickness backThickness material frontMaterial backMaterial color frontColor back legHeight plinth worktop topThickness sections adjustable rail joint hand inset gap handle pullout innerDrawer runner appliance endLeft endRight fillLeft fillRight light pelmet splash load legMode overhang backset topBox modulus creep rearSupport centreSupport lamination drawerMaterial hinge pullSpacing paintRAL sheen'.split(
      ' ',
    );
  const pick = (row, allowed) =>
    Object.fromEntries(
      allowed
        .filter((k) => ['number', 'boolean', 'string'].includes(typeof row?.[k]))
        .map((k) => [k, row[k]]),
    );
  const modules = (project.modules || []).map((m) => {
    const out = pick(m, keys);
    if (m.niche) out.niche = pick(m.niche, ['hl', 'hr', 'wf', 'wc', 'scribe']);
    out.cutout = pick(m.cutout, ['x', 'z', 'width', 'depth']);
    if (!Object.keys(out.cutout).length) delete out.cutout;
    out.cells = Object.fromEntries(
      Object.entries(m.cells || {}).map(([k, c]) => [k, pick(c, ['shelves', 'drawers', 'rail'])]),
    );
    out.partSettings = Object.fromEntries(
      Object.entries(m.partSettings || {}).map(([k, s]) => [
        k,
        {
          ...pick(s, [
            'material',
            'rotate',
            'widthOffset',
            'heightOffset',
            'band',
            'grain',
            'paintRAL',
            'sheen',
          ]),
          ...(Array.isArray(s.edges) ? { edges: s.edges.slice(0, 4).map(Boolean) } : {}),
        },
      ]),
    );
    return out;
  });
  const room = pick(project.room || {}, [
    'width',
    'height',
    'depth',
    'workHeight',
    'wallHeight',
    'upperHeight',
    'continuousRuns',
    'worktopBlank',
    'stoneBlank',
    'plinthBlank',
    'pelmetBlank',
  ]);
  room.features = (project.room?.features || []).map((f) =>
    pick(f, [
      'id',
      'type',
      'wall',
      'name',
      'x',
      'y',
      'z',
      'width',
      'height',
      'depth',
      'offset',
      'sill',
      'kind',
      'at',
      'bottom',
    ]),
  );
  return { name: project.name, modules, room, proposal };
}
export async function mountSharedProposal(el, snapshot) {
  styles();
  const p = snapshot?.proposal;
  if (!Array.isArray(p?.options)) {
    el.textContent = 'This proposal could not be opened.';
    return;
  }
  const t = translations[p.language] || translations.en;
  el.innerHTML =
    '<main class="op-share"><header class="op-actions op-noprint">' +
    action('print', t[15], 'primary') +
    '</header>' +
    documentHtml(p) +
    '<div class="op-viewer op-noprint"></div></main>';
  el.querySelector('[data-action="print"]').onclick = () => printProposal(p);
  if (snapshot.modules?.length) {
    const { mountViewer } = await import('./designer/index.js');
    return mountViewer(el.querySelector('.op-viewer'), { project: snapshot });
  }
}
