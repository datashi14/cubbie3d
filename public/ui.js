import { lengthFormData } from './units.js';
export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const paths = {
  cube: 'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5',
  plan: 'M3 3h18v18H3z M3 14h18 M14 3v11 M9 14v7',
  cabinet: 'M4 3h16v17H4z M12 3v17 M9 10v4 M15 10v4 M6 20v2 M18 20v2',
  stack: 'm12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',
  folder: 'M3 6h6l2 2h10v12H3z',
  costs: 'M5 2h14v20l-3-2-4 2-4-2-3 2z M8 7h8 M8 11h8 M8 15h4',
  spark: 'm12 3 2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z M20 2v4 M18 4h4',
  book: 'M12 6c-3-3-7-3-10-2v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 2z M12 6v15',
  user: 'M12 13a4 4 0 1 0 0-8 4 4 0 1 0 0 8 M4 21a8 7 0 0 1 16 0',
  down: 'm7 10 5 5 5-5',
  chevron: 'm9 6 6 6-6 6',
  plus: 'M12 5v14 M5 12h14',
  print: 'M6 8V3h12v5 M6 17H3V9h18v8h-3 M6 14h12v7H6z M17 12h1',
  tune: 'M3 6h9m4 0h5 M3 12h3m4 0h11 M3 18h11m4 0h3 M12 4v4 M6 10v4 M14 16v4',
  ruler: 'm3 16 13-13 5 5L8 21z M13 6l3 3 M10 9l2 2 M7 12l3 3',
  yield: 'M4 19V8m5 11V5m5 14v-9m5 9V3',
  panel: 'M3 5h18v14H3z M7 5v14',
  check: 'm4 12 5 5L20 6',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20 M12 11v5 M12 7v1',
  layers: 'm3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  expand: 'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
  list: 'M4 6h2m3 0h11 M4 12h2m3 0h11 M4 18h2m3 0h11',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  edit: 'm4 15 11-11 5 5L9 20l-6 1z M12 7l5 5',
  trash: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15',
  close: 'm5 5 14 14 M19 5 5 19',
  menu: 'M3 5h18 M3 12h18 M3 19h18',
  download: 'M12 3v12m-6-6 6 6 6-6 M3 16v5h18v-5',
  undo: 'M3 5v6h6 M3 11c6-10 18-7 18 3 0 4-3 7-7 7',
  ring: 'M12 2a10 10 0 1 0 10 10H12z M15 2v7h7a10 10 0 0 0-7-7z',
  terminal: 'm4 6 5 5-5 5 M12 17h8',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20 M9 9c0-4 8-4 7 0-.5 2-4 2-4 5 M12 17v.5',
  settings: 'M3 5h18 M3 12h18 M3 19h18 M7 2v6 M16 9v6 M9 16v6',
  save: 'M3 3h15l3 3v15H3z M7 3v6h9V3 M7 21v-8h10v8',
  swatch: 'M3 4h7v16H3z M10 11l6-6 5 5-11 11H5',
  checkcircle: 'M22 12a10 10 0 1 1-4-8 M7 12l4 4L21 5',
};
export const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.cube}"/></svg>`;
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? 'bw-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
export function download(name, body, type = 'text/plain') {
  const u = URL.createObjectURL(new Blob([body], { type })),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
export function formDialog(title, html, submit, label = 'Save changes') {
  const d = document.createElement('dialog');
  d.className = 'bw-dialog';
  d.innerHTML = `<form><header><h2>${esc(title)}</h2><button type="button" data-close class="icon-btn" aria-label="Close">${icon('close')}</button></header><div class="modal-body">${html}</div><footer><button type="button" data-close>Cancel</button><button type="submit" class="primary">${esc(label)}</button></footer></form>`;
  document.body.append(d);
  d.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => d.close()));
  d.onclose = () => d.remove();
  d.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    const data = lengthFormData(e.target);
    if (data && submit(data) !== false) d.close();
  };
  d.showModal();
  return d;
}

export const partCode = (rows, id) =>
  'P' + String(rows.findIndex((row) => row.id === id) + 1).padStart(2, '0');
