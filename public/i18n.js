import { rows } from './locales/messages.js';

export const locales = {
  en: 'English',
  de: 'Deutsch',
  es: 'Español',
  pl: 'Polski',
  pt: 'Português',
  ru: 'Русский',
};
const languages = Object.keys(locales);
const dictionary = new Map(rows.map((row) => [row[0], row]));
const persistedKey = 'cubbie3d.locale';
let current = 'en',
  observer = null,
  root = null;
const originals = new WeakMap(),
  attributeOriginals = new WeakMap();
const skip =
  '[translate=no],[data-i18n-skip],[contenteditable]:not([contenteditable=false]),script,style,svg,canvas,pre,code,textarea,datalist,#interface-language,#print-area,.op-card h2,.op-share,.op-proposal,.op-document,.op-offer-preview,.shared,.project-tag,.ds-object [data-module],.ds-prop>header h2,.ds-warnings,.ds-readout,.library-item strong,.project-card h2,.project-card h3,.ai-examples,.mat-item,.mat-detail h2,[data-catalog-item^="custom:"],[data-catalog-item^="assembly:custom:"],option[value^="custom:"],option[value^="assembly:custom:"],select[name=family] option:not([value=""])';
const fields =
  'button,a,label,legend,h1,h2,h3,h4,summary,th,option,[data-i18n],.nav-title,.version span,.crumb,#saved,.metric-label,.metric-note,.legend,.ds-kicker,.ds-caption,.op-card>header>small,.part-panel tr[data-id]>td:nth-child(5),.part-panel td[colspan],.op-stat>span,.op-empty,.empty-map,.page-title p,.help-card p,.op-top p,#provider,.bw-account>p,.account-card>p,.mat-detail dt,.review-section>p';
const attributes = ['aria-label', 'title', 'placeholder'];
const allowedOptions =
  'select[name=strategy],select[name=kind],select[name=source],select[name=handle],select[name=joint],select[name=appliance],select[name=runner],select[name=back],select[name=sheen],select[name=legMode],select[name=worktop],select[name=hand],select[name=grain],select[name=wall],select[name=feature],select[name=layout],select[name=target],select[name=family],select#measure-units,select#sheet';
const numberPhrases = [
  [/^Sheet (\d+)$/, ['Sheet $1', 'Platte $1', 'Tablero $1', 'Płyta $1', 'Placa $1', 'Лист $1']],
  [
    /^(\d+) of (\d+) pieces placed$/,
    [
      '$1 of $2 pieces placed',
      '$1 von $2 Teilen platziert',
      '$1 de $2 piezas colocadas',
      'Rozmieszczono $1 z $2 części',
      '$1 de $2 peças colocadas',
      'Размещено деталей: $1 из $2',
    ],
  ],
  [
    /^([\d., \u202f ]+) m of edge banding$/,
    [
      '$1 m of edge banding',
      '$1 m Kantenband',
      '$1 m de canto',
      '$1 m obrzeża',
      '$1 m de orla',
      '$1 м кромки',
    ],
  ],
  [
    /^([\d., \u202f ]+) ft of edge banding$/,
    [
      '$1 ft of edge banding',
      '$1 ft Kantenband',
      '$1 ft de canto',
      '$1 ft obrzeża',
      '$1 ft de orla',
      '$1 ft кромки',
    ],
  ],
  [
    /^Apply (\d+) changes$/,
    [
      'Apply $1 changes',
      '$1 Änderungen übernehmen',
      'Aplicar $1 cambios',
      'Zastosuj zmiany ($1)',
      'Aplicar $1 alterações',
      'Применить изменения ($1)',
    ],
  ],
];

export function translate(source, locale = current) {
  const index = languages.indexOf(locale);
  if (index <= 0 || typeof source !== 'string') return source;
  const key = source.trim();
  let value = dictionary.get(key)?.[index];
  if (!value) {
    const unit = key.match(/^(.*?)((?: · (?:mm|in|MPa|kg\/m²))| \((?:mm|in|%|[A-Z]{3})\))$/);
    const label = unit && dictionary.get(unit[1])?.[index];
    if (label) value = label + unit[2];
  }
  if (!value && key.startsWith('Add ')) {
    const item = dictionary.get(key.slice(4));
    if (item)
      value = [
        null,
        item[index] + ' hinzufügen',
        'Añadir ' + item[index],
        'Dodaj: ' + item[index],
        'Adicionar ' + item[index],
        'Добавить: ' + item[index],
      ][index];
  }
  if (!value && key.startsWith('Open ')) {
    const route = dictionary.get(key.slice(5));
    if (route)
      value = [null, 'Öffnen: ', 'Abrir: ', 'Otwórz: ', 'Abrir: ', 'Открыть: '][index] + route[index];
  }
  if (!value)
    for (const [pattern, translations] of numberPhrases) {
      if (pattern.test(key)) {
        value = key.replace(pattern, translations[index]);
        break;
      }
    }
  return value ? source.replace(key, () => value) : source;
}

function updateText(node) {
  const parent = node.parentElement;
  if (!parent || !node.data.trim() || parent.closest(skip)) return;
  const target = parent.closest(fields);
  if (!target) return;
  // A label can wrap a select whose entries are user-defined materials or projects.
  // Options without explicit values also derive their form value from their text.
  const option = parent.closest('option');
  if (option && (!option.hasAttribute('value') || !option.parentElement?.matches(allowedOptions))) return;
  const prior = originals.get(node);
  const source = prior && prior.last === node.data ? prior.source : node.data;
  const text = translate(source);
  if (text !== node.data) node.data = text;
  if (text !== source || prior) originals.set(node, { source, last: text });
}

function updateAttributes(el) {
  if (el.closest(skip)) return;
  const prior = attributeOriginals.get(el) || {};
  for (const attr of attributes) {
    const old = el.getAttribute(attr);
    if (!old) continue;
    const record = prior[attr],
      source = record?.last === old ? record.source : old;
    const value = translate(source);
    if (value !== old) el.setAttribute(attr, value);
    if (value !== source || record) prior[attr] = { source, last: value };
  }
  if (Object.keys(prior).length) attributeOriginals.set(el, prior);
}

function apply(tree) {
  if (tree.nodeType === 3) return updateText(tree);
  if (tree.nodeType !== 1 || tree.closest(skip)) return;
  const walker = document.createTreeWalker(tree, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node.nodeType === 1 && node.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  updateAttributes(tree);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === 3) updateText(node);
    else if (attributes.some((attr) => node.hasAttribute(attr))) updateAttributes(node);
  }
}

export function setLocale(locale) {
  current = Object.hasOwn(locales, locale) ? locale : 'en';
  try {
    localStorage.setItem(persistedKey, current);
  } catch {
    /* storage may be unavailable */
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = current;
    const picker = document.getElementById('interface-language');
    if (picker) picker.value = current;
    if (root) apply(root);
  }
  return current;
}
export function initI18n(locale) {
  if (!locale) {
    try {
      locale = localStorage.getItem(persistedKey);
    } catch {
      /* use English */
    }
  }
  observer?.disconnect();
  root = document.body;
  setLocale(locale);
  observer = new MutationObserver((records) => {
    for (const change of records) {
      if (change.type === 'childList') {
        for (const added of change.addedNodes) apply(added);
      } else if (change.type === 'characterData') updateText(change.target);
      else updateAttributes(change.target);
    }
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: attributes,
  });
}
