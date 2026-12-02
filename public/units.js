import { cleanMm } from './measurement.js';
// Geometry and persisted records always use millimetres. Convert at the UI boundary.
const unitKey = 'cubbie3d.units';
const inch = 25.4;
let current = 'mm';
try {
  if (globalThis.localStorage?.getItem(unitKey) === 'in') current = 'in';
} catch {
  /* A private browser session can still use the selector. */
}

export const getUnits = () => current;

export function setUnits(value) {
  if (value !== 'mm' && value !== 'in') throw Error('Choose mm or inches.');
  current = value;
  try {
    globalThis.localStorage?.setItem(unitKey, current);
  } catch {
    /* Session preference still applies. */
  }
}

const vulgarFractions = {
  '¼': '1/4',
  '½': '1/2',
  '¾': '3/4',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
  '⅓': '1/3',
  '⅔': '2/3',
  '⅙': '1/6',
  '⅚': '5/6',
};

export function parseLength(value, displayUnit = current) {
  let text = String(value ?? '')
    .trim()
    .replace(/−/g, '-')
    .replace(/[¼½¾⅛⅜⅝⅞⅓⅔⅙⅚]/g, (c) => ' ' + vulgarFractions[c])
    .trim();
  const suffix = text.match(/\s*(millimet(?:er|re)s?|mm|inches|inch|in|["″])\s*$/i);
  if (suffix) {
    displayUnit = /^m/i.test(suffix[1]) ? 'mm' : 'in';
    text = text.slice(0, suffix.index).trim();
  }
  let amount;
  const fraction = text.match(/^([+-]?)\s*(?:(\d+)(?:\s+|\s*-\s*))?(\d+)\s*\/\s*(\d+)$/);
  if (fraction && Number(fraction[4]) > 0) {
    amount =
      (fraction[1] === '-' ? -1 : 1) * (Number(fraction[2] || 0) + Number(fraction[3]) / Number(fraction[4]));
  } else if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
    amount = Number(text);
  } else {
    throw Error('Enter a length such as 18 mm, 0.75 in, or 24 3/4 in.');
  }
  const mm = amount * (displayUnit === 'in' ? inch : 1);
  if (!Number.isFinite(mm) || !['mm', 'in'].includes(displayUnit)) throw Error('Invalid length.');
  return cleanMm(mm);
}

// A decimal derived from metric stock must never be silently rounded to a tape mark.
export function formatLength(mm, unit = current) {
  if (mm === undefined || mm === null || mm === '' || !Number.isFinite(Number(mm))) return '';
  const value = Number(mm);
  if (unit === 'mm') return String(Number(value.toFixed(6)));
  const inches = value / inch;
  const ticks = Math.round(Math.abs(inches) * 64);
  if (Math.abs(ticks - Math.abs(inches) * 64) > 1e-7) return String(Number(inches.toFixed(5)));
  const whole = Math.floor(ticks / 64);
  let numerator = ticks % 64,
    denominator = 64;
  const sign = value < 0 && ticks ? '-' : '';
  if (!numerator) return sign + whole;
  while (numerator % 2 === 0) {
    numerator /= 2;
    denominator /= 2;
  }
  return sign + (whole ? whole + ' ' : '') + numerator + '/' + denominator;
}

export function lengthWithUnit(mm) {
  return formatLength(mm) + ' ' + current;
}
export function distanceUnit() {
  return current === 'in' ? 'ft' : 'm';
}
export function distanceValue(mm) {
  return Number((mm / (current === 'in' ? 304.8 : 1000)).toFixed(2));
}
export function areaWithUnit(m2) {
  return current === 'in' ? (m2 / 0.09290304).toFixed(2) + ' ft²' : m2.toFixed(2) + ' m²';
}

const attr = (s) =>
  String(s).replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]);
export function lengthInput(name, mm, { min, max, required = true, placeholder = '' } = {}) {
  const initial = Number.isFinite(Number(mm)) && mm !== '' && mm != null ? Number(mm) : '';
  return (
    '<input type="text" name="' +
    attr(name) +
    '" data-length="' +
    current +
    '" data-mm="' +
    initial +
    '" value="' +
    formatLength(initial) +
    '"' +
    (Number.isFinite(min) ? ' data-min-mm="' + min + '"' : '') +
    (Number.isFinite(max) ? ' data-max-mm="' + max + '"' : '') +
    (required ? ' required' : '') +
    (placeholder ? ' placeholder="' + attr(placeholder) + '"' : '') +
    ' maxlength="80" autocomplete="off">'
  );
}

export function readLengthInput(input) {
  // Preserve the source exactly when a stock dimension displays as a shortened decimal.
  const unit = input.dataset.length;
  if (input.value.trim() === '' && !input.required) return '';
  const mm =
    input.value === input.defaultValue && input.dataset.mm !== ''
      ? Number(input.dataset.mm)
      : parseLength(input.value, unit);
  if (input.dataset.minMm !== undefined && mm < Number(input.dataset.minMm))
    throw Error('Enter at least ' + formatLength(input.dataset.minMm, unit) + ' ' + unit + '.');
  if (input.dataset.maxMm !== undefined && mm > Number(input.dataset.maxMm))
    throw Error('Enter at most ' + formatLength(input.dataset.maxMm, unit) + ' ' + unit + '.');
  if (!Number.isFinite(mm)) throw Error('Invalid length.');
  return mm;
}

// Validation occurs before a consumer receives any new dimensions.
export function lengthFormData(form) {
  const data = new FormData(form);
  for (const input of form.querySelectorAll('input[data-length]:enabled')) {
    try {
      input.setCustomValidity('');
      data.set(input.name, String(readLengthInput(input)));
    } catch (error) {
      input.setCustomValidity(error.message);
      input.addEventListener('input', () => input.setCustomValidity(''), { once: true });
      input.reportValidity();
      return null;
    }
  }
  return data;
}
