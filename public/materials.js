import { action, cash, dialog, esc, field, opt, select, styles } from './ops-ui.js';
import { uid } from './ui.js';
import { lengthWithUnit as length, getUnits, lengthInput } from './units.js';
import {
  addMaterialStock,
  applyMaterialToModule,
  applyMaterialToSheet,
  materialLibrary,
  saveCustomMaterial,
} from './materials-model.js';

const priceField = (price) =>
  field(
    'price',
    'Price per blank (USD)',
    price ?? '',
    'number',
    'min="0" max="1000000000000" step="0.01" placeholder="Unpriced"',
  );
const priceValue = (value) => (value.trim() === '' ? null : Number(value));
const sizeField = (name, label, value, min, max) =>
  '<label>' + esc(label + ' (' + getUnits() + ')') + lengthInput(name, value, { min, max }) + '</label>';

function swatch(r) {
  return (
    '<span aria-hidden="true" class="mat-swatch ' +
    (r.grain === 'length' ? 'grain' : '') +
    '" style="--sample:' +
    esc(r.color) +
    '"></span>'
  );
}

function editMaterial(ctx, source, edit, commit) {
  const familyOptions = [...new Set(materialLibrary(ctx.state).map((r) => r.family))]
    .sort()
    .map((f) => '<option value="' + esc(f) + '"></option>')
    .join('');
  const title = edit ? 'Edit material' : source ? 'Duplicate material' : 'New material';
  const row = source || {
    name: '',
    family: '',
    nominal: '',
    thickness: 18,
    width: 2438.4,
    height: 1219.2,
    price: null,
    grain: 'length',
    color: '#cdb68f',
    finish: '',
    band: '',
  };
  dialog(
    title,
    field(
      'name',
      'Material name',
      row.name + (source && !edit ? ' copy' : ''),
      'text',
      'required maxlength="120"',
    ) +
      field('family', 'Family', row.family, 'text', 'required list="material-families" maxlength="80"') +
      '<datalist id="material-families">' +
      familyOptions +
      '</datalist>' +
      field(
        'nominal',
        'Nominal size label',
        row.nominal,
        'text',
        'maxlength="80" placeholder="e.g. 3/4 in"',
      ) +
      sizeField('thickness', 'Actual thickness', row.thickness, 0.1, 1000) +
      sizeField('width', 'Blank length', row.width, 1, 100000) +
      sizeField('height', 'Blank width', row.height, 1, 100000) +
      select(
        'grain',
        'Grain direction',
        opt('length', 'Along blank length', row.grain) + opt('none', 'No grain', row.grain),
      ) +
      field('color', 'Preview color', row.color, 'color') +
      field('finish', 'Finish', row.finish, 'text', 'maxlength="120"') +
      field('band', 'Edge band', row.band, 'text', 'maxlength="120"') +
      priceField(row.price),
    'Save material',
    (data) => {
      const next = { ...data, id: edit ? row.id : uid(), price: priceValue(data.price) };
      for (const key of ['width', 'height', 'thickness']) next[key] = Number(data[key]);
      const draft = { ...ctx.state };
      saveCustomMaterial(draft, next);
      commit(draft.customMaterials, next.id);
    },
  );
}

// Keep the draft available for retry if storage is full or a newer tab has saved.
function store(ctx, receiver, changes) {
  const before = Object.keys(changes).map((key) => [key, Object.hasOwn(receiver, key), receiver[key]]);
  Object.assign(receiver, changes);
  try {
    if (ctx.save() === false) throw Error('Could not save on this device.');
  } catch (error) {
    for (const [key, existed, value] of before) {
      if (existed) receiver[key] = value;
      else delete receiver[key];
    }
    throw error;
  }
}

export function mountMaterials(el, ctx) {
  styles();
  if (!document.querySelector('link[data-materials]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.dataset.materials = '';
    css.href = new URL('./materials.css', import.meta.url);
    document.head.append(css);
  }
  el.innerHTML = '<div class="ops mat-library"></div>';
  const root = el.firstElementChild;
  let selected = materialLibrary(ctx.state)[0].id,
    family = '',
    query = '';

  const render = () => {
    const all = materialLibrary(ctx.state);
    const families = [...new Set(all.map((r) => r.family))].sort();
    const shown = all.filter(
      (r) =>
        (!family || family === r.family) &&
        [r.name, r.family, r.nominal, r.finish, r.band].some((v) =>
          v.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    );
    const current = shown.find((r) => r.id === selected) || shown[0];
    if (current) selected = current.id;
    const custom = ctx.state.customMaterials || [];
    const detail = current
      ? '<section class="op-box mat-detail"><div class="op-heading"><div><p class="op-muted">' +
        esc(current.family + (custom.some((r) => r.id === current.id) ? ' · My material' : '')) +
        '</p><h2>' +
        esc(current.name) +
        '</h2></div>' +
        swatch(current) +
        '</div>' +
        '<dl>' +
        [
          ['Nominal size', current.nominal || '—'],
          ['Actual thickness', length(current.thickness)],
          ['Blank size', length(current.width) + ' × ' + length(current.height)],
          ['Grain', current.grain === 'length' ? 'Along blank length' : 'No grain'],
          ['Finish', current.finish || '—'],
          ['Edge band', current.band || '—'],
          ['Price per blank', current.price == null ? 'Unpriced' : cash(current.price)],
        ]
          .map(([title, value]) => '<div><dt>' + esc(title) + '</dt><dd>' + esc(value) + '</dd></div>')
          .join('') +
        '</dl><p class="op-help">Measure your stock before cutting. The designer uses the actual thickness.</p>' +
        '<div class="op-actions">' +
        action('planner', 'Use in cut planner', 'primary') +
        action('cabinet', 'Apply to design') +
        action('stock', 'Add to stock') +
        '</div><div class="op-actions mat-edit">' +
        action('duplicate', 'Duplicate material') +
        (custom.some((r) => r.id === current.id)
          ? action('edit', 'Edit material') + action('remove', 'Remove')
          : '') +
        '</div></section>'
      : '';
    root.innerHTML =
      '<header class="op-top"><div><h1>Material library</h1><p>Board sizes, finishes and prices for your workshop.</p></div>' +
      action('new', 'New material', 'primary') +
      '</header><div class="op-tools mat-filters">' +
      field('search', 'Find material', query, 'search', 'placeholder="Name, finish or size"') +
      select(
        'family',
        'Family',
        opt('', 'All families', family) + families.map((f) => opt(f, f, family)).join(''),
      ) +
      '</div><div class="mat-layout"><div class="mat-list" aria-label="Material samples">' +
      (shown
        .map(
          (r) =>
            '<button type="button" class="mat-item" data-material="' +
            esc(r.id) +
            '" aria-pressed="' +
            (r.id === selected) +
            '">' +
            swatch(r) +
            '<span><strong>' +
            esc(r.name) +
            '</strong><small>' +
            esc([r.family, r.nominal].filter(Boolean).join(' · ')) +
            '</small></span></button>',
        )
        .join('') || '<p class="op-help">No matching materials.</p>') +
      '</div>' +
      detail +
      '</div>';
  };
  function commit(rows, id) {
    store(ctx, ctx.state, { customMaterials: rows });
    selected = id;
    family = '';
    query = '';
    render();
  }
  root.oninput = (e) => {
    if (e.target.name !== 'search') return;
    query = e.target.value;
    const caret = e.target.selectionStart;
    render();
    const input = root.querySelector('[name=search]');
    input.focus();
    if (caret != null) input.setSelectionRange(caret, caret);
  };
  root.onchange = (e) => {
    if (e.target.name === 'family') {
      family = e.target.value;
      render();
    }
  };
  root.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.material) {
      selected = b.dataset.material;
      render();
      root.querySelector('[aria-pressed=true]')?.focus();
      return;
    }
    const current = materialLibrary(ctx.state).find((r) => r.id === selected);
    try {
      switch (b.dataset.action) {
        case 'new':
          editMaterial(ctx, null, false, commit);
          break;
        case 'duplicate':
          editMaterial(ctx, current, false, commit);
          break;
        case 'edit':
          editMaterial(ctx, current, true, commit);
          break;
        case 'remove':
          if (
            confirm(
              'Remove ' +
                current.name +
                ' from your library? Existing designs and purchased stock will keep their specifications.',
            )
          ) {
            commit(
              ctx.state.customMaterials.filter((r) => r.id !== selected),
              '',
            );
          }
          break;
        case 'planner': {
          const draft = { ...ctx.project };
          applyMaterialToSheet(draft, current);
          store(ctx, ctx.project, { settings: draft.settings });
          ctx.navigate('planner');
          ctx.notify('Default blank and new part material set to ' + current.name + '.');
          break;
        }
        case 'cabinet': {
          const modules = ctx.project.modules || [];
          if (!modules.length) {
            ctx.notify('Add a cabinet or furniture item in the designer first.');
            break;
          }
          dialog(
            'Apply material to design',
            select(
              'moduleId',
              'Cabinet or furniture',
              modules.map((m) => opt(m.id, m.name, modules[0].id)).join(''),
            ) +
              select(
                'target',
                'Board position',
                opt('case', 'Carcass or furniture frame', 'case') + opt('back', 'Cabinet back panel', 'case'),
              ) +
              '<p class="op-help op-wide">Uses ' +
              esc(current.name) +
              ' at ' +
              esc(length(current.thickness)) +
              ' actual thickness.</p>',
            'Apply material',
            (data) => {
              const draft = {
                ...ctx.project,
                modules: modules.map((m) => (m.id === data.moduleId ? { ...m } : m)),
              };
              applyMaterialToModule(draft, data.moduleId, data.target, current);
              store(ctx, ctx.project, { modules: draft.modules });
              ctx.navigate('designer');
              ctx.notify('Applied ' + current.name + ' to the design.');
            },
          );
          break;
        }
        case 'stock':
          dialog(
            'Add material to stock',
            field('qty', 'Number of blanks', 1, 'number', 'min="1" max="10000" step="1" required') +
              priceField(current.price),
            'Add to stock',
            (data) => {
              const draft = { ...ctx.state };
              addMaterialStock(draft, current, Number(data.qty), priceValue(data.price));
              store(ctx, ctx.state, { stock: draft.stock, terms: draft.terms });
              ctx.notify('Added ' + data.qty + ' × ' + current.name + ' to stock.');
            },
          );
          break;
      }
    } catch (error) {
      ctx.notify(error.message);
    }
  };
  render();
  return { refreshUnits: render };
}
