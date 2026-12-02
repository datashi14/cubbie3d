import { icon, esc, uid } from './ui.js';
import { optimize, defaultSettings } from './optimizer.js';
import { copyProject } from './ops-backup.js';
import { mountPlanner } from './planner.js';
import { makeModule, defaultRoom, buildProject, toCutParts } from './designer/model.js';
const storeKey = 'cubbie3d.workspace.v1';
const views = {
  planner: ['Cut planner', 'plan'],
  designer: ['Cabinet designer', 'cabinet'],
  assistant: ['AI assistant', 'spark'],
  projects: ['Projects', 'folder'],
  stock: ['Material stock', 'stack'],
  costs: ['Costs & proposals', 'costs'],
  account: ['Sync & sharing', 'user'],
  help: ['Field guide', 'book'],
};
function blank(name) {
  return {
    id: uid(),
    name,
    parts: [],
    settings: { ...defaultSettings },
    modules: [],
    room: defaultRoom(),
    keptOffcuts: [],
  };
}
function sample() {
  const p = blank('Studio bookcase');
  const m = makeModule('bookcase', {
    name: 'Bookcase',
    width: 820,
    height: 1100,
    depth: 340,
    shelves: 3,
    back: 'none',
  });
  p.modules = [m];
  p.parts = toCutParts(buildProject(p));
  return p;
}
function initial() {
  const p = sample();
  return { version: 1, projects: [p], activeId: p.id, stock: [] };
}
let lastSaved = null;
let state,
  loadError = '',
  storageReadOnly = false;
try {
  const raw = localStorage.getItem(storeKey);
  lastSaved = raw;
  state = raw ? JSON.parse(raw) : initial();
  if (
    !Array.isArray(state.projects) ||
    !state.projects.length ||
    !state.projects.find((p) => p.id === state.activeId)
  )
    throw Error('Invalid workspace');
} catch {
  state = initial();
  loadError =
    'The saved workspace could not be read. Export or recover the browser data before replacing it.';
  storageReadOnly = true;
}
const $ = (id) => document.getElementById(id);
let cleanup,
  renderId = 0,
  toastTimer;
function notify(msg) {
  $('toast').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').textContent = ''), 4500);
}
function active() {
  return state.projects.find((p) => p.id === state.activeId) || state.projects[0];
}
function save() {
  if (storageReadOnly) {
    notify(loadError);
    return false;
  }
  try {
    if (localStorage.getItem(storeKey) !== lastSaved) {
      notify('Another tab saved newer edits. Open Projects to back up this tab before reloading.');
      $('saved').textContent = 'Newer edits in another tab';
      return false;
    }
    const encoded = JSON.stringify(state);
    localStorage.setItem(storeKey, encoded);
    lastSaved = encoded;
    $('saved').innerHTML = icon('checkcircle', 15) + 'Saved on device';
    return true;
  } catch {
    $('saved').textContent = 'Storage full · export a backup';
    notify('Browser storage is unavailable. Export your workspace from Projects.');
    return false;
  }
}
function normalize(p) {
  if (!p || typeof p.name !== 'string' || !Array.isArray(p.parts) || !Array.isArray(p.modules))
    throw Error('Invalid project');
  p.settings = { ...defaultSettings, ...p.settings };
  p.room = { ...defaultRoom(), ...p.room };
  return p;
}
let view;
const ctx = {
  get project() {
    return active();
  },
  get state() {
    return state;
  },
  save,
  notify,
  refresh: () => render(),
  navigate,
  selectProject(id) {
    if (state.projects.some((p) => p.id === id)) {
      state.activeId = id;
      normalize(active());
      save();
    }
  },
  newProject(name) {
    const p = blank(name);
    state.projects.push(p);
    state.activeId = p.id;
    save();
    navigate('designer');
  },
  replaceProject(value) {
    const p = normalize(value);
    state.projects[state.projects.findIndex((v) => v.id === state.activeId)] = p;
    state.activeId = p.id;
    save();
  },
  loadProject(value) {
    const p = normalize(copyProject(value)),
      i = state.projects.findIndex((v) => v.id === p.id);
    if (i < 0) state.projects.push(p);
    else state.projects[i] = p;
    state.activeId = p.id;
    save();
    navigate(p.modules.length ? 'designer' : 'planner');
  },
  getPlan() {
    const p = active();
    return optimize(
      p.parts,
      p.settings,
      state.stock.filter((r) => r.sourceProjectId !== p.id),
    );
  },
  onParts(parts) {
    const p = active();
    p.parts = [...p.parts.filter((r) => !r.moduleId), ...parts];
    save();
    navigate('planner');
    notify('Design parts sent to the cut planner');
  },
};
function navButton(key) {
  const [name, i] = views[key];
  return `<button class="navbtn ${view === key ? 'active' : ''}" data-nav="${key}" ${view === key ? 'aria-current="page"' : ''}>${icon(i, 18)}${esc(name)}</button>`;
}
function sidebar() {
  $('sidebar').innerHTML =
    `<div class="brand"><img src="/mark.svg" alt="">Cubbie3D</div><nav aria-label="Workspace navigation"><div class="navsection"><div class="nav-title">Workbench</div>${['planner', 'designer', 'assistant'].map(navButton).join('')}</div><div class="navsection"><div class="nav-title">Library</div>${['projects', 'stock', 'costs'].map(navButton).join('')}</div></nav><div class="sidefoot">${navButton('account')}${navButton('help')}<div class="version"><span>Personal studio</span><span>v0.1</span></div></div>`;
  $('sidebar')
    .querySelectorAll('[data-nav]')
    .forEach(
      (b) =>
        (b.onclick = () => {
          closeMenu();
          navigate(b.dataset.nav);
        }),
    );
}
function closeMenu() {
  $('sidebar').classList.remove('open');
  document.querySelector('.mobile-scrim')?.remove();
}
$('menu').onclick = () => {
  if ($('sidebar').classList.contains('open')) return closeMenu();
  $('sidebar').classList.add('open');
  const b = document.createElement('button');
  b.className = 'mobile-scrim';
  b.setAttribute('aria-label', 'Close navigation');
  b.onclick = closeMenu;
  document.body.append(b);
};
$('profile').onclick = () => navigate('account');
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});
function navigate(key) {
  if (!Object.hasOwn(views, key)) key = 'planner';
  if (location.hash === '#' + key) render();
  else location.hash = key;
}
function help(el) {
  const cards = [
    [
      'planner',
      'Sheet cutting',
      'Set the board size, trim and kerf. Select a part to locate it on the map or select an offcut to reserve it.',
    ],
    [
      'designer',
      'Furniture design',
      'Choose a preset, configure the room and joinery, then send the generated panels to the cut planner.',
    ],
    [
      'stock',
      'Material inventory',
      'Record boards and reels, allocate edge banding and recover useful offcuts for another job.',
    ],
    [
      'costs',
      'Estimating',
      'Price your stock and hardware, then prepare a branded proposal with design options.',
    ],
    ['assistant', 'AI editing', 'Review changes from quick commands or connect a local tool-capable model.'],
    [
      'projects',
      'Data and backups',
      'Projects live in this browser. Download a backup in the project library or sync a snapshot to your personal server.',
    ],
  ];
  el.innerHTML = `<div class="page-title"><div><h1>Field guide</h1><p>Design, cut, and document a cabinet project.</p></div></div><div class="help-grid">${cards.map(([v, title, desc]) => `<section class="panel help-card"><h2>${title}</h2><p>${desc}</p><button data-go="${v}">Open ${views[v][0]}</button></section>`).join('')}</div><section class="panel help-card" style="margin-top:16px"><h2>Interface language</h2><select id="interface-language" aria-label="Interface language">${[
    ['en', 'English'],
    ['de', 'Deutsch'],
    ['es', 'Español'],
    ['pl', 'Polski'],
    ['pt', 'Português'],
    ['ru', 'Русский'],
  ]
    .map(([v, l]) => `<option value="${v}">${l}</option>`)
    .join('')}</select></section>`;
  el.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => navigate(b.dataset.go)));
  const select = $('interface-language');
  select.value = localStorage.getItem('cubbie3d.locale') || 'en';
  select.onchange = async () => {
    const { setLocale } = await import('./i18n.js');
    setLocale(select.value);
  };
}
async function render() {
  const turn = ++renderId;
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  view = location.hash.slice(1);
  if (!Object.hasOwn(views, view)) view = 'planner';
  sidebar();
  $('crumb').textContent = views[view][0];
  document.title = views[view][0] + ' · Cubbie3D';
  const parent = $('content');
  const el = document.createElement('div');
  parent.replaceChildren(el);
  try {
    normalize(active());
    let result;
    if (view === 'planner') result = mountPlanner(el, ctx);
    else if (view === 'designer') result = (await import('./designer/index.js')).mountDesigner(el, ctx);
    else if (view === 'assistant') result = (await import('./assistant.js')).mountAssistant(el, ctx);
    else if (view === 'account') result = await (await import('./account.js')).mountAccount(el, ctx);
    else if (view === 'help') help(el);
    else result = await (await import('./operations.js')).mountOperations(el, ctx, view);
    if (turn === renderId) cleanup = result;
    else if (typeof result === 'function') result();
  } catch (e) {
    el.textContent = 'The workspace could not open this view. ' + e.message;
    console.error(e);
  }
}
async function start() {
  const token = new URLSearchParams(location.search).get('share');
  if (token) {
    const host = document.createElement('main');
    host.className = 'shared';
    document.body.replaceChildren(host);
    try {
      const response = await fetch('/api/shares/' + encodeURIComponent(token));
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Shared project unavailable');
      document.title = data.project.name + ' · Cubbie3D';
      if (data.kind === 'proposal')
        await (await import('./operations.js')).mountSharedProposal(host, data.project);
      else {
        const title = document.createElement('h1');
        title.textContent = data.project.name;
        const pane = document.createElement('div');
        host.append(title, pane);
        (await import('./designer/index.js')).mountViewer(pane, { project: data.project });
      }
    } catch (e) {
      host.textContent = e.message;
    }
    return;
  }
  save();
  if (loadError) notify(loadError);
  window.addEventListener('hashchange', render);
  await render();
}
start();
import('./i18n.js').then((m) => m.initI18n(localStorage.getItem('cubbie3d.locale') || 'en')).catch(() => {});
