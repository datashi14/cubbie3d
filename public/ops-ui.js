import { lengthFormData } from './units.js';
import { quoteCurrency } from './ops-currency.js';
export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const opt = (v, label, current) =>
  '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(label) + '</option>';
export const action = (id, label, variant = '', data = '') =>
  '<button type="button" class="op-btn ' +
  variant +
  '" data-action="' +
  id +
  '" data-id="' +
  esc(data) +
  '">' +
  esc(label) +
  '</button>';
export const field = (name, title, value = '', type = 'text', attrs = '') =>
  '<label>' +
  esc(title) +
  '<input name="' +
  name +
  '" type="' +
  type +
  '" value="' +
  esc(value) +
  '" ' +
  attrs +
  '></label>';
export const select = (name, title, options) =>
  '<label>' + esc(title) + '<select name="' + name + '">' + options + '</select></label>';
export const area = (name, title, value = '', attrs = '') =>
  '<label class="op-wide">' +
  esc(title) +
  '<textarea name="' +
  name +
  '" rows="3" ' +
  attrs +
  '>' +
  esc(value) +
  '</textarea></label>';
export const fmt = (n, d = 1) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: d });
export const cash = (n, c = quoteCurrency, language = 'en') => {
  try {
    return new Intl.NumberFormat(language, { style: 'currency', currency: c }).format(n);
  } catch {
    return fmt(n, 2) + ' ' + esc(c);
  }
};
export function dialog(title, fields, submit, finish) {
  const d = document.createElement('dialog');
  d.className = 'op-dialog';
  d.setAttribute('aria-label', title);
  d.innerHTML =
    '<form><header><h2>' +
    esc(title) +
    '</h2><button type="button" aria-label="Close" class="op-x">×</button></header><div class="op-form">' +
    fields +
    '</div><p class="op-error" role="alert"></p><footer><button class="op-btn" type="button" data-dismiss>Cancel</button><button class="op-btn primary" type="submit">' +
    esc(submit) +
    '</button></footer></form>';
  document.body.append(d);
  d.onclose = () => d.remove();
  d.querySelector('.op-x').onclick = d.querySelector('[data-dismiss]').onclick = () => d.close();
  d.onsubmit = async (event) => {
    event.preventDefault();
    const submitter = event.submitter;
    if (submitter) submitter.disabled = true;
    try {
      const data = lengthFormData(event.target);
      if (!data) return;
      await finish(Object.fromEntries(data), event.target);
      d.close();
    } catch (error) {
      d.querySelector('.op-error').textContent = error.message || String(error);
    } finally {
      if (submitter) submitter.disabled = false;
    }
  };
  d.showModal();
  return d;
}
export function download(filename, blob) {
  const ref = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = ref;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(ref), 1500);
}
export function readFile(accept, done, onError) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = async () => {
    try {
      if (input.files[0]) await done(input.files[0]);
    } catch (e) {
      onError(e.message);
    }
  };
  input.click();
}
export function styles() {
  if (document.querySelector('link[data-bw-operations]')) return;
  const l = document.createElement('link');
  l.dataset.bwOperations = '1';
  l.rel = 'stylesheet';
  l.href = new URL('./ops.css', import.meta.url);
  document.head.append(l);
}
