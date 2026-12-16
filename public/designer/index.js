import { shelfPreview } from './shelf-preview.js';
import { isStoragePantry, pantryLayouts } from './pantry.js';
import { fitEpsilon } from '../measurement.js';
import { makeModule, presets, uid, buildProject, defaultRoom, footprint, r1 } from './model.js';
import { reviewCutList } from '../cut-list.js';
import { componentList, componentAction } from './custom-editor.js';
import { drawerKits } from './drawer-kits.js';
import { createView } from './view.js';
import { assemblyTypes, catalogName, modulesForItem, placeInRoom } from './catalog.js';
import { designCatalog } from './catalog-ui.js';
import { referenceTypes } from './references.js';
import { attachFloorPlan } from './floor-plan.js';
import { alignModes, alignmentChanges } from './arrange.js';
import { furnitureTypes, frameError } from './furniture.js';
import { materialLibrary } from '../materials-model.js';
import {
  getUnits,
  formatLength,
  lengthWithUnit,
  lengthInput,
  lengthFormData,
  readLengthInput,
  areaWithUnit,
  distanceValue,
  distanceUnit,
} from '../units.js';
import {
  esc,
  printSheet,
  drillingHtml,
  workshopRows,
  stoneHtml,
  routerFile,
  elevationSvg,
  saveFile,
} from './documents.js';
import { formDialog, icon } from '../ui.js';

const css = () => {
  if (!document.querySelector('link[data-ds]')) {
    const l = document.createElement('link');
    l.dataset.ds = 'true';
    l.rel = 'stylesheet';
    l.href = new URL('./designer.css', import.meta.url);
    document.head.append(l);
  }
};
const btn = (id, label, ic = '', ex = '') =>
  '<button type="button" data-d="' +
  id +
  '" ' +
  ex +
  '>' +
  (ic ? icon(ic, 16) : '') +
  esc(label) +
  '</button>';
const ico = (id, title, ic, disabled = false) =>
  '<button type="button" class="ds-icon" title="' +
  esc(title) +
  '" aria-label="' +
  esc(title) +
  '" data-d="' +
  id +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  icon(ic, 17) +
  '</button>';
const option = (v, l, sel) =>
  '<option value="' + esc(v) + '" ' + (v === sel ? 'selected' : '') + '>' + esc(l) + '</option>';
const fld = (k, label, v, type = 'text', attrs = '') =>
  '<label class="ds-field">' +
  esc(label) +
  '<input name="' +
  k +
  '" type="' +
  type +
  '" value="' +
  esc(v) +
  '" ' +
  attrs +
  '></label>';
const num = (k, label, v, min = 0, max = 12000) =>
  label.endsWith('· mm')
    ? '<label class="ds-field">' +
      esc(label.replace(/mm$/, getUnits())) +
      lengthInput(k, v, { min, max }) +
      '</label>'
    : fld(k, label, v, 'number', 'required step="1" min="' + min + '" max="' + max + '"');
const quantity = (name, label, value, max) =>
  '<div class="ds-quantity">' +
  num(name, label, value, 0, max) +
  '<button type="button" data-quantity="' +
  name +
  '" data-step="-1" aria-label="Remove ' +
  (name === 'shelves' ? 'a shelf' : 'a drawer') +
  '">−</button>' +
  '<button type="button" data-quantity="' +
  name +
  '" data-step="1" aria-label="Add ' +
  (name === 'shelves' ? 'a shelf' : 'a drawer') +
  '">+</button></div>';
const sel = (k, label, items, current) =>
  '<label class="ds-field">' +
  esc(label) +
  '<select name="' +
  k +
  '">' +
  items.map((it) => (Array.isArray(it) ? option(it[0], it[1], current) : option(it, it, current))).join('') +
  '</select></label>';
const chk = (k, label, v, userLabel = false) =>
  '<label class="ds-chk"' +
  (userLabel ? ' translate="no"' : '') +
  '><input type="checkbox" name="' +
  k +
  '" ' +
  (v ? 'checked' : '') +
  '>' +
  esc(label) +
  '</label>';
const grid = (...fields) => '<div class="ds-formgrid">' + fields.join('') + '</div>';
const section = (name, fields, opened = false) =>
  '<details data-section="' +
  esc(name) +
  '" ' +
  (opened ? 'open' : '') +
  '><summary>' +
  esc(name) +
  '</summary>' +
  fields +
  '</details>';
const copy = (o) => JSON.parse(JSON.stringify(o));
function fields(form, typed, flags = []) {
  const out = {};
  for (const [key, v] of form) {
    out[key] = typed.includes(key) ? Number(v) : v;
  }
  for (const key of flags) out[key] = form.has(key);
  return out;
}
const materialList = (state) =>
  '<datalist id="ds-materials">' +
  [
    ...new Set([
      'Birch plywood',
      'Natural oak',
      'Hardboard',
      'Paint-grade MDF',
      ...materialLibrary(state).map((m) => m.name),
      ...(state.stock ?? []).map((x) => x.material ?? x.name).filter(Boolean),
    ]),
  ]
    .map((v) => option(v, v))
    .join('') +
  '</datalist>';
const languages = [
  ['en', 'English'],
  ['de', 'Deutsch'],
  ['es', 'Español'],
  ['pl', 'Polski'],
  ['pt', 'Português'],
  ['ru', 'Русский'],
];
const toggle = (id, label, status) => btn(id, label, '', 'aria-pressed="' + Boolean(status) + '"');
const msg = (ctx, v) => ctx.notify?.(v);
function dataTable(head, rows) {
  return (
    '<div class="ds-scroll"><table><thead><tr>' +
    head.map((h) => '<th>' + esc(h) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map((row) => '<tr>' + row.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>'
  );
}
export function mountViewer(el, ctx) {
  css();
  const project = ctx.project ?? ctx;
  const data = buildProject(project);
  el.innerHTML =
    '<section class="ds ds-shared"><div class="ds-stage"><canvas aria-label="Interactive 3D cabinet presentation"></canvas></div><div class="ds-rail">' +
    btn('open', 'Open fronts') +
    btn('dims', 'Dimensions') +
    btn('measure', 'Measure corners') +
    btn('fit', 'Fit view') +
    '<span class="ds-readout" role="status"></span></div></section>';
  const read = el.querySelector('.ds-readout'),
    opts = { photo: true, onMeasure: (s) => (read.textContent = s) };
  const view = createView(el.querySelector('canvas'), data, opts);
  el.onclick = (e) => {
    const b = e.target.closest('[data-d]');
    if (!b) return;
    const key = b.dataset.d;
    if (key === 'fit') view.reset();
    else {
      opts[key] = !opts[key];
      b.setAttribute('aria-pressed', String(opts[key]));
      view.change({ [key]: opts[key] });
      read.textContent = key === 'measure' && opts.measure ? 'Choose two corners' : '';
    }
  };
  return () => {
    view.dispose();
    el.onclick = null;
  };
}
export function mountDesigner(el, ctx) {
  css();
  const p = ctx.project,
    state = ctx.state ?? {};
  p.modules ??= [];
  p.room ??= defaultRoom();
  p.room.features ??= [];
  state.cabinetPresets ??= [];
  state.assemblyPresets ??= [];
  const gallery = designCatalog();
  let catalogGroup = 'Kitchen';
  const savedModules = () => [
    ...new Map([...(p.cabinetPresets ?? []), ...state.cabinetPresets].map((v) => [v.id, v])).values(),
  ];
  const wanted = ctx.takeFocusModule?.();
  let selected = (p.modules.find((m) => m.id === wanted) || p.modules[0])?.id,
    part = null,
    component = null,
    page = 'Drawing',
    inspector = 'Cabinet',
    view,
    data,
    cam,
    openDetails = [],
    lastInspectorType,
    history = (p.designHistory ??= { undo: [], redo: [] });
  const modes = {
    open: false,
    pantryDrawers: false,
    section: false,
    byBoard: false,
    dims: false,
    sag: false,
    room: Boolean(p.room.showEnvelope),
    measure: false,
    photo: false,
    move: false,
    hidden: [],
    hiddenLayers: [],
    hiddenParts: [],
  };
  let language = p.docLanguage ?? 'en',
    onlySelected = false,
    onlyDrilled = false,
    groupDrill = true,
    edgeDrill = true;
  const active = () => p.modules.find((m) => m.id === selected);
  const snapshot = () => JSON.stringify({ modules: p.modules, room: p.room });
  function record(fn) {
    const before = snapshot();
    fn();
    if (snapshot() !== before) {
      history.undo.push(before);
      if (history.undo.length > 20) history.undo.shift();
      history.redo.length = 0;
    }
    ctx.save();
    draw();
  }
  function travel(direction) {
    const from = history[direction];
    if (!from?.length) return;
    history[direction === 'undo' ? 'redo' : 'undo'].push(snapshot());
    Object.assign(p, JSON.parse(from.pop()));
    if (!active()) selected = p.modules[0]?.id;
    ctx.save();
    draw();
  }
  function note(text) {
    const e = el.querySelector('.ds-readout');
    if (e) e.textContent = text;
  }
  function nextX() {
    return p.modules.reduce(
      (max, m) => Math.max(max, Number(m.x ?? 0) + footprint(makeModule(m.type, m)).width),
      0,
    );
  }
  function addItem(key, name = '') {
    const saved = savedModules();
    const modules = modulesForItem(key, {
      room: p.room,
      savedModules: saved,
      savedAssemblies: state.assemblyPresets,
    });
    if (p.modules.length + modules.length > 150) {
      msg(ctx, 'A local project can contain up to 150 items.');
      return false;
    }
    const placed = placeInRoom(modules, p.modules, { ...defaultRoom(), ...p.room });
    if (getUnits() === 'in' && !key.includes('custom:')) {
      for (const m of placed) m.cutPrecision = 'exact';
    }
    if (name.trim())
      for (const m of placed) m.name = placed.length === 1 ? name.trim() : name.trim() + ' / ' + m.name;
    record(() => {
      p.modules.push(...placed);
      selected = placed[0].id;
      part = null;
      inspector = 'Cabinet';
      page = 'Drawing';
      if (view) view.reset();
      cam = null;
    });
    msg(ctx, catalogName(key, saved, state.assemblyPresets) + ' added to drawing');
  }
  function saveArrangement() {
    if (state.assemblyPresets.length >= 1000)
      return msg(ctx, 'The arrangement library has reached its 1,000-entry limit.');
    const members = p.modules
      .map((m, i) =>
        chk(
          'member-' + i,
          m.name + ' · X ' + lengthWithUnit(m.x ?? 0) + ', Z ' + lengthWithUnit(m.z ?? 0),
          true,
          true,
        ),
      )
      .join('');
    formDialog(
      'Save arrangement',
      fld('label', 'Arrangement name', p.name || 'My arrangement', 'text', 'required maxlength="100"') +
        '<fieldset><legend>Include in this arrangement</legend>' +
        members +
        '</fieldset>',
      (f) => {
        const modules = p.modules.filter((_, i) => f.has('member-' + i));
        const name = f.get('label').trim();
        if (!modules.length || !name) {
          msg(ctx, 'Enter a name and select at least one item.');
          return false;
        }
        if (modules.length > 150) {
          msg(ctx, 'Select up to 150 items for an arrangement.');
          return false;
        }
        state.assemblyPresets.push({ id: uid(), name, modules: copy(modules) });
        gallery.reset();
        catalogGroup = 'My designs';
        page = 'Catalog';
        ctx.save();
        draw();
        msg(ctx, 'Arrangement saved to My designs');
      },
      'Save arrangement',
    );
  }
  function alignDialog() {
    const items = p.modules.map((m) => [
      m.id,
      m.name + ' · X ' + lengthWithUnit(m.x ?? 0) + ', Z ' + lengthWithUnit(m.z ?? 0),
    ]);
    const members = items.map(([, label], i) => chk('move-' + i, label, false, true)).join('');
    formDialog(
      'Align items',
      grid(
        sel('reference', 'Reference item', items, selected),
        sel(
          'alignMode',
          'Alignment',
          Object.entries(alignModes).map(([key, [label]]) => [key, label]),
          'back',
        ),
      ) +
        '<fieldset><legend>Items to move</legend>' +
        members +
        '</fieldset>',
      (f) => {
        const reference = f.get('reference');
        const ids = p.modules.filter((_, i) => f.has('move-' + i)).map((m) => m.id);
        let changes;
        try {
          changes = alignmentChanges(p.modules, reference, ids, f.get('alignMode'));
        } catch (error) {
          msg(ctx, error.message);
          return false;
        }
        const positions = new Map(changes.map((v) => [v.id, v]));
        record(() => {
          for (const m of p.modules)
            if (positions.has(m.id)) {
              const position = positions.get(m.id);
              m.x = position.x;
              m.z = position.z;
            }
          selected = reference;
          part = null;
        });
        msg(ctx, changes.length + (changes.length === 1 ? ' item aligned' : ' items aligned'));
      },
      'Align items',
    );
  }
  function addDialog() {
    const available = savedModules();
    const items = Object.entries(presets)
      .map(([k, v]) => [k, v[0]])
      .concat(
        Object.entries(assemblyTypes).map(([k, label]) => ['assembly:' + k, label]),
        available.map((x) => ['custom:' + x.id, x.name + ' (saved)']),
        state.assemblyPresets.map((x) => ['assembly:custom:' + x.id, x.name + ' (saved arrangement)']),
      );
    formDialog(
      'Add cabinet',
      grid(
        sel('type', 'Preset', items, 'base'),
        fld('name', 'Cabinet name', '', 'text', 'placeholder="Use preset name" maxlength="100"'),
      ),
      (f) => addItem(f.get('type'), f.get('name')),
      'Add cabinet',
    );
  }
  function roomDialog() {
    const r = { ...defaultRoom(), ...p.room };
    formDialog(
      'Room and kitchen levels',
      grid(
        num('width', 'Room width · mm', r.width, 400),
        num('depth', 'Room depth · mm', r.depth, 400),
        num('height', 'Ceiling · mm', r.height, 400),
        num('workHeight', 'Work surface · mm', r.workHeight, 250),
        num('wallHeight', 'Wall cabinets start · mm', r.wallHeight, 300),
        num('upperHeight', 'Tall units finish · mm', r.upperHeight, 450),
        chk('update', 'Align cabinets to these levels', false),
        chk('continuousRuns', 'Join continuous tops, plinths and pelmets', r.continuousRuns),
        num('worktopBlank', 'Laminate blank length · mm', r.worktopBlank, 100),
        num('stoneBlank', 'Stone blank length · mm', r.stoneBlank, 100),
        num('plinthBlank', 'Plinth blank length · mm', r.plinthBlank, 100),
        num('pelmetBlank', 'Pelmet blank length · mm', r.pelmetBlank, 100),
      ),
      (f) => {
        const v = fields(
          f,
          [
            'width',
            'height',
            'depth',
            'workHeight',
            'wallHeight',
            'upperHeight',
            'worktopBlank',
            'stoneBlank',
            'plinthBlank',
            'pelmetBlank',
          ],
          ['continuousRuns'],
        );
        delete v.update;
        if (v.upperHeight <= v.wallHeight || v.upperHeight > v.height) {
          msg(ctx, 'Upper cabinet height must lie between wall-cabinet start and ceiling.');
          return false;
        }
        record(() => {
          Object.assign(p.room, v);
          modes.room = true;
          if (f.has('update'))
            for (const m of p.modules) {
              if (['wall', 'openUpper', 'hood'].includes(m.type)) {
                m.y = v.wallHeight;
                m.height = v.upperHeight - v.wallHeight;
              } else if (
                isStoragePantry(m.type) ||
                ['larder', 'drawerPantry', 'fridge', 'pullout'].includes(m.type)
              )
                m.height = v.upperHeight;
              else if (m.worktop !== 'none') m.height = v.workHeight - (m.topThickness ?? 30);
            }
        });
      },
    );
  }
  function roomFeature() {
    formDialog(
      'Room feature',
      grid(
        sel('kind', 'Feature', ['Door', 'Window', 'Column', 'Niche'], 'Door'),
        sel('wall', 'Wall', ['back', 'front', 'left', 'right'], 'back'),
        num('at', 'Offset along wall · mm', 200),
        num('sill', 'Height above floor · mm', 0),
        num('depth', 'Column / niche depth · mm', 300, 1),
        num('width', 'Width · mm', 800, 10),
        num('height', 'Height · mm', 2000, 10),
      ),
      (f) => {
        const v = fields(f, ['at', 'sill', 'width', 'height', 'depth']);
        const limit = ['front', 'back'].includes(v.wall) ? p.room.width : p.room.depth;
        if (v.at + v.width > limit + fitEpsilon || v.sill + v.height > p.room.height + fitEpsilon) {
          msg(ctx, 'The feature extends beyond this wall.');
          return false;
        }
        record(() => {
          p.room.features.push({ ...v, id: uid() });
          modes.room = true;
        });
      },
      'Add feature',
    );
  }
  function canEditStorage(m) {
    return (
      m && m.type !== 'custom' && !furnitureTypes.includes(m.type) && !Object.hasOwn(referenceTypes, m.type)
    );
  }
  function shelfSummary(model) {
    const upper = model.panels.filter((p) => /^sh\d+-\d+$/.test(p.key)).length;
    const separators = model.panels.filter((p) => p.key.startsWith('pantry-divider-')).length;
    return (
      upper +
      (upper === 1 ? ' upper shelf' : ' upper shelves') +
      (separators
        ? ' + ' +
          separators +
          (separators === 1 ? ' fixed shelf above the drawers' : ' fixed shelves above the drawers')
        : '')
    );
  }
  function inspectorValues(m, form, submit = false) {
    const inputs = [...form.querySelectorAll('input[data-length]')];
    const numeric = [...form.querySelectorAll('input[type=number],input[data-length]')].map((n) => n.name);
    const flags = [...form.querySelectorAll('input[type=checkbox]')].map((n) => n.name);
    if (!(submit ? form.reportValidity() : form.checkValidity()))
      throw Error('Finish entering a valid measurement.');
    const values = new FormData(form);
    for (const input of inputs) values.set(input.name, readLengthInput(input));
    const result = fields(values, numeric, flags);
    if (canEditStorage(m) && Number(m.sections) === 1 && m.cells?.[0] && result.sections === 1) {
      result.cells = { ...m.cells, 0: { ...m.cells[0], shelves: result.shelves, drawers: result.drawers } };
    }
    const storageInputs = inputs.filter((input) => input.name.startsWith('storage:'));
    if (storageInputs.length) {
      result.pantryStorage = structuredClone(m.pantryStorage ?? {});
      for (const input of storageInputs) {
        const [, key, field] = input.name.split(':');
        const row = (result.pantryStorage[key] ??= {});
        const value = values.get(input.name);
        if (value === '') delete row[field];
        else row[field] = Number(value);
        if (!Object.keys(row).length) delete result.pantryStorage[key];
        delete result[input.name];
      }
    }
    if (
      getUnits() === 'in' &&
      inputs.some((input) => input.value !== input.defaultValue || input.dataset.unitDraft)
    )
      result.cutPrecision = 'exact';
    return result;
  }
  function updateFields(m) {
    let v;
    try {
      v = inspectorValues(m, el.querySelector('#ds-props'), true);
    } catch (error) {
      msg(ctx, error.message);
      return;
    }
    if (furnitureTypes.includes(m.type)) {
      const error = frameError({ ...makeModule(m.type, m), ...v });
      if (error) {
        msg(ctx, error);
        return;
      }
    }
    if (
      m.type === 'blindBase' &&
      v.blindWidth >= v.width - v.fillLeft - v.fillRight - 2 * v.gap - v.thickness
    ) {
      msg(ctx, 'Reduce the blind width to leave an access opening.');
      return;
    }
    if (
      v.width <=
      2 * v.thickness +
        v.fillLeft +
        v.fillRight +
        (v.endLeft ? v.thickness : 0) +
        (v.endRight ? v.thickness : 0)
    ) {
      msg(ctx, 'Allow space for both sides and the interior opening.');
      return;
    }

    record(() => Object.assign(m, v));
    msg(ctx, 'Cabinet updated');
    return true;
  }
  function storageControls(model) {
    const groups = new Map();
    for (const panel of model.panels.filter((panel) => panel.pantryStorage)) {
      const group = panel.pantryStorage.group;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(panel);
    }
    const labels = {
      elevation: 'Bottom from cabinet floor',
      depth: 'Depth',
      height: 'Front height',
      thickness: 'Fixed shelf thickness',
      runnerLength: 'Runner length',
    };
    return section(
      'Individual storage dimensions',
      '<p>Leave fields empty to use automatic measurements.</p>' +
        [...groups]
          .map(([group, panels]) =>
            section(
              group,
              panels
                .map(
                  (panel) =>
                    '<fieldset class="ds-storage-row"><legend>' +
                    esc(panel.label) +
                    '</legend>' +
                    grid(
                      ...Object.entries(panel.pantryStorage.defaults).map(
                        ([field, size]) =>
                          '<label class="ds-field">' +
                          esc(labels[field] + ' · ' + getUnits()) +
                          lengthInput(
                            'storage:' + panel.pantryStorage.settingsKey + ':' + field,
                            model.m.pantryStorage?.[panel.pantryStorage.settingsKey]?.[field],
                            {
                              min: panel.key.startsWith('rack-') && field === 'depth'
                                ? 25
                                : ({ depth: 80, height: 40, thickness: 6, runnerLength: 200 }[field] ?? 0),
                              max: panel.key.startsWith('rack-') && field === 'depth'
                                ? 160
                                : ({ thickness: 80, runnerLength: 1200 }[field] ?? 12000),
                              required: false,
                              placeholder: 'Auto · ' + formatLength(size),
                            },
                          ) +
                          '</label>',
                      ),
                    ) +
                    '</fieldset>',
                )
                .join(''),
            ),
          )
          .join(''),
    );
  }
  function props(model) {
    const m = model.m;
    if (Object.hasOwn(referenceTypes, m.type)) {
      return (
        '<form id="ds-props">' +
        '<p>Room reference. Dimensions and position are used for layout and clearance checks.</p>' +
        section(
          'Furniture size',
          grid(
            fld('name', 'Name', m.name, 'text', 'required maxlength="100"'),
            num('width', 'Width · mm', m.width, 100),
            num('height', 'Height · mm', m.height, 100),
            num('depth', 'Depth · mm', m.depth, 100),
            fld('color', 'Color', m.color, 'color'),
          ),
          true,
        ) +
        section(
          'Position',
          grid(
            num('x', 'X · mm', m.x, -12000),
            num('z', 'Z · mm', m.z, -12000),
            num('y', 'Elevation · mm', m.y),
          ),
        ) +
        '<p class="ds-draft-status" role="status"></p><button type="submit" class="primary">Apply changes</button></form>' +
        btn('preset', 'Save as preset')
      );
    }
    if (m.type === 'custom') {
      return (
        '<form id="ds-props">' +
        section(
          'Piece dimensions',
          grid(
            fld('name', 'Name', m.name, 'text', 'required maxlength="100"'),
            num('width', 'Width · mm', m.width, 1, 10000),
            num('height', 'Height · mm', m.height, 1, 10000),
            num('depth', 'Depth · mm', m.depth, 1, 10000),
            num('thickness', 'Stock thickness · mm', m.thickness, 1, 150),
            fld('material', 'Sheet stock', m.material, 'text', 'list="ds-materials" required'),
            fld('color', 'Finish', m.color, 'color'),
          ),
          true,
        ) +
        section(
          'Position',
          grid(
            num('x', 'X · mm', m.x, -12000),
            num('y', 'Elevation · mm', m.y),
            num('z', 'Z · mm', m.z, -12000),
          ),
        ) +
        '<button class="primary" type="submit">Apply changes</button></form>' +
        componentList(m) +
        btn('preset', 'Save as preset')
      );
    }
    if (furnitureTypes.includes(m.type)) {
      return (
        '<form id="ds-props">' +
        section(
          'Furniture size',
          grid(
            fld('name', 'Name', m.name, 'text', 'required maxlength="100"'),
            num('width', 'Width · mm', m.width, 100),
            num('height', 'Height · mm', m.height, 100),
            num('depth', 'Depth · mm', m.depth, 100),
            m.type === 'diningChair' ? num('seatHeight', 'Seat height · mm', m.seatHeight, 100) : '',
            num('legInset', 'Leg inset · mm', m.legInset, 0, 600),
            num('apronHeight', 'Apron height · mm', m.apronHeight, 6, 400),
          ),
          true,
        ) +
        section(
          'Boards and finish',
          grid(
            fld('material', 'Sheet stock', m.material, 'text', 'list="ds-materials" required'),
            num('thickness', 'Stock thickness · mm', m.thickness, 6, 60),
            fld('color', 'Finish', m.color, 'color'),
          ),
        ) +
        section(
          'Position',
          grid(
            num('x', 'X · mm', m.x, -12000),
            num('y', 'Elevation · mm', m.y),
            num('z', 'Z · mm', m.z, -12000),
          ),
        ) +
        '<button type="submit" class="primary">Apply changes</button></form><div class="ds-stack">' +
        btn('preset', 'Save as preset') +
        '</div>'
      );
    }
    return (
      '<form id="ds-props">' +
      section(
        'Cabinet size',
        grid(
          fld('name', 'Name', m.name, 'text', 'required maxlength="100"'),
          num('width', 'Width · mm', m.width, 100),
          num('height', 'Height · mm', m.height, 100),
          num('depth', 'Depth · mm', m.depth, 100),
        ),
        true,
      ) +
      section(
        'Shelves and drawers',
        (isStoragePantry(m.type)
          ? sel('pantryLayout', 'Pantry layout', Object.entries(pantryLayouts), m.pantryLayout ?? 'split')
          : '') +
          '<p data-storage-summary>' +
          esc(shelfSummary(model)) +
          '</p>' +
          grid(
            '<div data-upper-shelves ' +
              (isStoragePantry(m.type) && m.pantryLayout !== 'split' ? 'hidden' : '') +
              '>' +
              quantity(
                'shelves',
                m.sections === 1 ? 'Upper shelves' : 'Shelves per column',
                m.sections === 1 ? (m.cells?.[0]?.shelves ?? m.shelves) : m.shelves,
                30,
              ) +
              '</div>',
            quantity(
              'drawers',
              m.sections === 1 ? 'Pull-out drawers' : 'Drawers per column',
              m.sections === 1 ? (m.cells?.[0]?.drawers ?? m.drawers) : m.drawers,
              20,
            ),
            isStoragePantry(m.type)
              ? '<div data-lower-zone ' +
                  (m.pantryLayout === 'drawers' ? 'hidden' : '') +
                  '>' +
                  num('pantryDrawerZone', 'Lower drawer zone · mm', m.pantryDrawerZone, 200, 2000) +
                  '</div>'
              : '',
            isStoragePantry(m.type) || m.drawersBehindDoors
              ? '<div data-upper-shelves ' +
                  (isStoragePantry(m.type) && m.pantryLayout !== 'split' ? 'hidden' : '') +
                  '>' +
                  chk('drawerDivider', 'Keep fixed shelf above the drawers', m.drawerDivider !== false) +
                  '</div>'
              : '',
          ) +
          (m.sections > 1
            ? '<p>Use “Configure a column” for a different shelf or drawer count in one column.</p>' +
              btn('cell', 'Configure a column')
            : '') +
          '<button type="button" data-storage-save>Save shelf and drawer changes</button>',
        isStoragePantry(m.type),
      ) +
      section(
        'Position',
        grid(
          num('x', 'X · mm', m.x, -12000),
          num('y', 'Elevation · mm', m.y, 0),
          num('z', 'Z · mm', m.z, -12000),
        ),
      ) +
      section(
        'Boards and finish',
        grid(
          fld('material', 'Carcass board', m.material, 'text', 'list="ds-materials" required'),
          num('thickness', 'Board thickness · mm', m.thickness, 6, 60),
          fld('frontMaterial', 'Front board', m.frontMaterial, 'text', 'list="ds-materials" required'),
          fld('color', 'Carcass finish', m.color, 'color'),
          fld('frontColor', 'Front finish', m.frontColor, 'color'),
          fld('paintRAL', 'Front paint · RAL code', m.paintRAL, 'text', 'maxlength="12"'),
          sel('sheen', 'Paint sheen', ['Matt', 'Satin', 'Gloss'], m.sheen),
          fld('drawerMaterial', 'Drawer kit board', m.drawerMaterial, 'text', 'list="ds-materials" required'),
          fld('backMaterial', 'Back material', m.backMaterial, 'text', 'required'),
          num('backThickness', 'Back thickness · mm', m.backThickness, 1, 36),
          sel('back', 'Back fitting', ['overlay', 'groove', 'none'], m.back),
          num('backset', 'Groove inset · mm', m.backset, 6, 90),
        ),
      ) +
      section(
        'Doors and drawers',
        grid(
          num(
            'doors',
            m.doorsDeferred ? 'Future door leaves' : 'Door leaves',
            m.doors,
            0,
            m.type === 'blindBase' ? 1 : 8,
          ),
          chk('doorsDeferred', 'Leave doors off for now', m.doorsDeferred),
          m.type === 'blindBase'
            ? num('blindWidth', 'Blind section width · mm', m.blindWidth, m.thickness)
            : '',
          sel('hand', 'Single-door hinge', ['left', 'right'], m.hand),
          sel(
            'handle',
            'Handle style',
            [
              ['bar', 'Bar pull'],
              ['knob', 'Knob'],
              ['cup', 'Cup pull'],
              ['edgePull', 'Edge pull'],
              ['push', 'Push-to-open'],
              ['gola', 'Handleless Gola profile'],
              ['none', 'None'],
            ],
            m.handle,
          ),
          sel(
            'pullOrientation',
            'Bar direction',
            [
              ['auto', 'Automatic'],
              ['horizontal', 'Horizontal'],
              ['vertical', 'Vertical'],
            ],
            m.pullOrientation,
          ),
          num('pullHeight', 'Handle height on front (%)', m.pullHeight, 5, 95),
          num('pullInset', 'Door handle inset · mm', m.pullInset, 8, 250),
          sel(
            'edgePullPosition',
            'Edge pull position',
            [
              ['top', 'Top edge'],
              ['bottom', 'Bottom edge'],
            ],
            m.edgePullPosition,
          ),
          sel('hinge', 'Hinge family', ['Concealed 35 mm', 'Blum CLIP top', 'Emuca cup hinge'], m.hinge),
          sel(
            'golaPosition',
            'Gola rail position',
            [
              ['top', 'Top edge'],
              ['bottom', 'Bottom edge'],
            ],
            m.golaPosition,
          ),
          num('pullSpacing', 'Pull fixing centres · mm', m.pullSpacing, 16, 600),
          num('gap', 'Front gap · mm', m.gap, 1, 20),
          chk('inset', 'Inset fronts', m.inset),
          sel(
            'runner',
            'Runner system',
            ['Side mount', 'Undermount', 'Push to open', ...Object.keys(drawerKits)],
            m.runner,
          ),
          chk('innerDrawer', 'Purchased inner drawer', m.innerDrawer),
          isStoragePantry(m.type)
            ? ''
            : chk('drawersBehindDoors', 'Drawers behind doors', m.drawersBehindDoors),
        ),
      ) +
      section(
        'Door design',
        (m.doorsDeferred
          ? '<p>Door settings are saved for later. Clear “Leave doors off for now” to preview the fitted doors and add them to the cut list.</p>'
          : '') +
          grid(
            sel(
              'doorStyle',
              'Door style',
              [
                ['slab', 'Slab'],
                ['shaker', 'Shaker'],
              ],
              m.doorStyle ?? m.pantryFrontStyle ?? 'slab',
            ),
            num('doorBorder', 'Shaker border width · mm', m.doorBorder ?? 54, 12, 150),
            num('doorRecess', 'Shaker recess depth · mm', m.doorRecess ?? 4, 1, 20),
          ),
      ) +
      section(
        'Interior and joinery',
        grid(
          num('sections', 'Columns', m.sections, 1, 8),
          isStoragePantry(m.type) ? num('pantryRackCount', 'Racks per door', m.pantryRackCount, 0, 8) : '',
          isStoragePantry(m.type)
            ? num('pantryRackDepth', 'Door rack depth · mm', m.pantryRackDepth, 25, 160)
            : '',
          chk('adjustable', 'Shelves on pins', m.adjustable),
          chk('rail', 'Hanging rail', m.rail),
          chk('pullout', 'Pull-out insert', m.pullout),
          sel('joint', 'Carcass joints', ['screw', 'cam'], m.joint),
          num('load', 'Shelf load · kg/m²', m.load, 0, 500),
          num('topBox', 'Top box height · mm', m.topBox, 0, 1500),
        ),
      ) +
      section(
        'Shelf load simulation',
        grid(
          num('modulus', 'Elastic modulus · MPa', m.modulus, 500, 25000),
          sel(
            'creep',
            'Deflection multiplier',
            [
              ['1', '1 × immediate'],
              ['1.5', '1.5 ×'],
              ['2', '2 ×'],
              ['3.25', '3.25 ×'],
            ],
            String(m.creep),
          ),
          sel(
            'lamination',
            'Effective stiffness',
            [
              ['1', 'Single board'],
              ['2', 'Two loose boards'],
              ['5.5', 'Glued double board'],
            ],
            String(m.lamination),
          ),
          chk('rearSupport', 'Rear edge fully supported', m.rearSupport),
          chk('centreSupport', 'Centre upright support', m.centreSupport),
        ),
      ) +
      section(
        'Feet, fillers and light',
        grid(
          num('legHeight', 'Leg height · mm', m.legHeight, 0, 400),
          sel('legMode', 'Foot layout', ['auto', 'four'], m.legMode),
          chk('plinth', 'Front plinth', m.plinth),
          num('pelmet', 'Pelmet height · mm', m.pelmet, 0, 250),
          chk('light', 'LED lighting', m.light),
          chk('endLeft', 'Left end panel', m.endLeft),
          chk('endRight', 'Right end panel', m.endRight),
          num('fillLeft', 'Left filler · mm', m.fillLeft, 0, 500),
          num('fillRight', 'Right filler · mm', m.fillRight, 0, 500),
        ),
      ) +
      section(
        'Worktop and appliances',
        grid(
          sel('worktop', 'Surface', ['none', 'laminate', 'stone'], m.worktop),
          num('topThickness', 'Top thickness · mm', m.topThickness, 8, 120),
          num('overhang', 'Overhang · mm', m.overhang, 0, 600),
          num('splash', 'Splashback height · mm', m.splash, 0, 1800),
          sel(
            'appliance',
            'Appliance',
            ['None', 'Sink', 'Hob', 'Oven', 'Dishwasher', 'Hood', 'Refrigerator'],
            m.appliance,
          ),
        ),
      ) +
      (model.panels.some((panel) => panel.pantryStorage) ? storageControls(model) : '') +
      '<p class="ds-draft-status" role="status"></p>' +
      '<button type="submit" class="primary">Apply changes</button></form>' +
      '<div class="ds-stack">' +
      btn('preset', 'Save as preset') +
      btn('cell', 'Configure a column') +
      btn('niche', 'Fit to measured niche') +
      (m.appliance === 'Hob' || m.appliance === 'Sink' ? btn('cutout', 'Set worktop cutout') : '') +
      '</div>'
    );
  }
  function partsPanel(model) {
    const current = model.panels.find((x) => x.id === part) ?? model.panels[0];
    if (!current)
      return Object.hasOwn(referenceTypes, model.m.type)
        ? '<p>Room reference furniture has no cut-list parts.</p>'
        : '<p>This opening uses purchased fittings.</p>';
    return (
      '<label class="ds-field">Selected part<select id="ds-part">' +
      model.panels.map((p) => option(p.id, p.label, current.id)).join('') +
      '</select></label>' +
      '<p>' +
      [current.width, current.height, current.thickness].map((v) => formatLength(v)).join(' × ') +
      ' ' +
      getUnits() +
      '</p>' +
      btn('editpart', 'Edit panel', 'edit') +
      shelfPreview(current) +
      '<h3>Drilling</h3>' +
      dataTable(
        ['Operation', 'X (' + getUnits() + ')', 'Y (' + getUnits() + ')', 'Ø (' + getUnits() + ')'],
        current.holes.map((h) => [h.kind, ...[h.x, h.y, h.diam].map((v) => formatLength(v))]),
      ) +
      '<h3>Hardware</h3>' +
      dataTable(
        ['Article', 'Qty'],
        model.hardware.map((h) => [h.name, h.qty]),
      )
    );
  }
  function editPanel(m) {
    const model = data.modules.find((x) => x.m.id === m.id),
      b = model.panels.find((x) => x.id === part) ?? model.panels[0],
      ov = m.partSettings?.[b.key] ?? {};
    formDialog(
      'Edit ' + b.label,
      grid(
        fld('material', 'Board', b.material, 'text', 'required list="ds-materials"'),
        fld('band', 'Band material', b.band ?? '', 'text', 'list="ds-materials"'),
        sel(
          'paintMode',
          'Panel paint',
          [
            ['inherit', 'Use cabinet finish'],
            ['custom', 'Specify RAL'],
            ['clear', 'Unpainted'],
          ],
          Object.hasOwn(ov, 'paintRAL') ? (ov.paintRAL ? 'custom' : 'clear') : 'inherit',
        ),
        fld('paintRAL', 'RAL code', b.paint?.ral ?? '', 'text', 'maxlength="12"'),
        sel('sheen', 'Paint sheen', ['Matt', 'Satin', 'Gloss'], b.paint?.sheen ?? m.sheen),
        sel('grain', 'Panel grain direction', ['width', 'height'], b.grain),
        chk('rotate', 'Allow rotation on sheet', b.rotate),
        num(
          'widthOffset',
          'Far width face offset · mm',
          ov.widthOffset ?? 0,
          1 - b.width + (ov.widthOffset ?? 0),
          2000,
        ),
        num(
          'heightOffset',
          'Far height face offset · mm',
          ov.heightOffset ?? 0,
          1 - b.height + (ov.heightOffset ?? 0),
          2000,
        ),
        ...['Top', 'Right', 'Bottom', 'Left'].map((x, i) => chk('e' + i, x + ' edge band', b.edges[i])),
      ),
      (f) => {
        record(() => {
          m.partSettings ??= {};
          m.partSettings[b.key] = {
            ...(f.get('paintMode') === 'inherit'
              ? {}
              : {
                  paintRAL: f.get('paintMode') === 'clear' ? '' : f.get('paintRAL').trim(),
                  sheen: f.get('sheen'),
                }),
            material: f.get('material'),
            band: f.get('band'),
            grain: f.get('grain'),
            rotate: f.has('rotate'),
            widthOffset: Number(f.get('widthOffset')),
            heightOffset: Number(f.get('heightOffset')),
            edges: [0, 1, 2, 3].map((i) => f.has('e' + i)),
          };
        });
      },
    );
  }
  function summary() {
    const counters = new Map();
    for (const item of data.hardware) counters.set(item.name, (counters.get(item.name) ?? 0) + item.qty);
    const sag = data.parts
      .filter((x) => x.sag !== undefined)
      .map((x) => [x.name, lengthWithUnit(x.sag), lengthWithUnit(r1(x.width / 200))]);
    return (
      '<div class="ds-report"><h2>Bill of materials</h2>' +
      dataTable(
        ['Board', 'Parts', 'Area', 'Edge band'],
        data.boards.map((x) => [
          x.material,
          x.qty,
          areaWithUnit(x.area),
          distanceValue(x.banding * 1000) + ' ' + distanceUnit(),
        ]),
      ) +
      btn('swap', 'Replace a board across the project', 'swatch') +
      '<h2>Hardware</h2>' +
      dataTable(['Article', 'Quantity'], [...counters]) +
      '<h2>Purchased parts</h2>' +
      dataTable(
        ['Item', 'Material', 'Size · ' + getUnits()],
        data.bought.map((x) => [
          x.name,
          x.material,
          [x.width, x.height, x.thickness].map((v) => formatLength(v)).join(' × '),
        ]),
      ) +
      '<h2>Shelf deflection</h2><p>Estimated under self-weight and the cabinet’s specified uniform load. Two-way grillage with configurable support, material modulus and long-term deflection multiplier.</p>' +
      dataTable(['Shelf', 'Estimate', 'Span / 200'], sag) +
      '</div>'
    );
  }
  function docs() {
    const hasStone = data.bought.some((v) => v.material === 'Stone'),
      notches = data.parts.filter((p) => p.notch),
      angles = [...new Set(data.modules.map((v) => v.m.angle))];
    return (
      '<div class="ds-report"><h2>Shop documents</h2><div class="ds-docgrid"><section><h3>Drilling cards</h3><p>Find each part in the cabinet, then print its drilling, glue and mating-part details.</p>' +
      sel('lang', 'Document headings', languages, language) +
      chk('scope', 'Selected cabinet only', onlySelected) +
      chk('group', 'Group repeated parts', groupDrill) +
      chk('drilled', 'Only parts with machining', onlyDrilled) +
      chk('edges', 'Include edge-only parts', edgeDrill) +
      btn('drill', 'Print drilling cards', 'print') +
      '</section>' +
      '<section><h3>Stone order</h3><p>Dimensioned slabs, waterfall ends, splashbacks and rectangular appliance openings.</p>' +
      btn('stone', 'Print stone order', 'print', hasStone ? '' : 'disabled') +
      '</section>' +
      '<section><h3>Router templates</h3><p>Full-size corner profiles for cabinets fitted with Gola rails.</p>' +
      sel(
        'router',
        'Panel',
        notches.map((p) => [p.id, p.name]),
        notches[0]?.id,
      ) +
      num('strip', 'Template strip depth · mm', 100, 40, 1000) +
      btn('svg', 'SVG template', 'download', notches.length ? '' : 'disabled') +
      btn('dxf', 'DXF template', 'download', notches.length ? '' : 'disabled') +
      '</section>' +
      '<section><h3>Elevation drawing</h3><p>Front elevations grouped by cabinet orientation.</p>' +
      sel(
        'wall',
        'Orientation',
        angles.map((v) => [v, v + '°']),
        angles[0],
      ) +
      fld('annotation', 'Drawing note', '', 'text', 'maxlength="150"') +
      btn('elevation', 'Save SVG', 'download') +
      btn('elevationpng', 'Save PNG', 'download') +
      '</section></div></div>'
    );
  }
  function tools() {
    return (
      '<div class="ds-rail">' +
      ['move', 'open', 'section', 'dims', 'room', 'measure', 'byBoard', 'sag', 'photo']
        .map((key, i) =>
          toggle(
            key,
            [
              'Move',
              'Open fronts',
              'Section',
              'Dimensions',
              'Room',
              'Measure',
              'By board',
              'Shelf sag',
              'Presentation',
            ][i],
            modes[key],
          ),
        )
        .join('') +
      (p.modules.some((m) => isStoragePantry(m.type) || m.drawersBehindDoors)
        ? toggle(
            'pantryDrawers',
            p.modules.some((m) => isStoragePantry(m.type))
              ? 'Extend pantry drawers'
              : 'Extend interior drawers',
            modes.open && modes.pantryDrawers,
          )
        : '') +
      btn('layers', 'Layers', 'layers') +
      btn('photoExport', 'Save PNG', 'download') +
      '</div>'
    );
  }
  let previewFrame, savedFormValues;
  const formValues = (form) => JSON.stringify([...new FormData(form)]);
  function withAppliedDimensions(action) {
    const form = el.querySelector('#ds-props');
    const pending = form && (formValues(form) !== savedFormValues || form.querySelector('[data-unit-draft]'));
    if (!pending) return action();
    if (!form.reportValidity()) return;
    formDialog(
      'Apply pending cabinet changes?',
      '<p>Apply the dimensions in the drawing before preparing the cut list. Cancel to keep editing.</p>',
      () => {
        if (!updateFields(active())) return false;
        action();
      },
      'Apply changes and continue',
    );
  }
  function queuePreview(form) {
    cancelAnimationFrame(previewFrame);
    previewFrame = requestAnimationFrame(() => {
      const m = active();
      if (!view || !m || !form.isConnected) return;
      const status = form.querySelector('.ds-draft-status');
      try {
        const draft = inspectorValues(m, form);
        if (draft.pantryLayout) {
          const individual = form.querySelector('[data-section="Individual storage dimensions"]');
          if (individual) individual.hidden = draft.pantryLayout !== (m.pantryLayout ?? 'split');
          for (const item of form.querySelectorAll('[data-upper-shelves]'))
            item.hidden = draft.pantryLayout !== 'split';
          for (const item of form.querySelectorAll('[data-lower-zone]'))
            item.hidden = draft.pantryLayout === 'drawers';
        }
        const preview = buildProject({
          ...p,
          modules: p.modules.map((v) => (v.id === m.id ? { ...v, ...draft } : v)),
        });
        view.setData(preview);
        const storage = form.querySelector('[data-storage-summary]');
        if (storage) storage.textContent = shelfSummary(preview.modules.find((item) => item.m.id === m.id));
        const warnings = preview.warnings.filter(
          (w) => w.moduleId === m.id && !data.warnings.some((old) => old.text === w.text),
        );
        if (status)
          status.textContent = warnings.length ? warnings[0].text : 'Live preview · Apply changes to save';
      } catch (error) {
        if (status) status.textContent = error.message;
      }
    });
  }
  function draw() {
    cancelAnimationFrame(previewFrame);
    if (view) {
      cam = { ...view.cam };
      view.dispose();
      view = null;
    }
    const opened = el.querySelectorAll('#ds-props details');
    if (opened.length) openDetails = [...opened].filter((d) => d.open).map((d) => d.dataset.section);
    data = buildProject(p);
    const model = data.modules.find((x) => x.m.id === selected) ?? data.modules[0];
    selected = model?.m.id;
    if (model?.m.type !== lastInspectorType) openDetails = [];
    lastInspectorType = model?.m.type;
    const selectedShape = model?.solids.find(
      (s) => !s.decorative && (part ? s.panelId === part : component && s.componentId === component),
    );
    const dimensionReadout = selectedShape
      ? '<p class="ds-component-size" role="status"><strong>' +
        esc(selectedShape.name) +
        '</strong> · Width ' +
        lengthWithUnit(selectedShape.w) +
        ' · Height ' +
        lengthWithUnit(selectedShape.h) +
        ' · Depth ' +
        lengthWithUnit(selectedShape.d) +
        '</p>'
      : '';
    el.innerHTML =
      '<section class="ds"><div class="ds-heading"><div><p class="ds-kicker">Furniture studio</p><h1>3D designer</h1><p>' +
      esc(p.name || 'Untitled project') +
      ' · ' +
      data.modules.length +
      ' items · ' +
      data.parts.length +
      ' panel parts</p></div><div class="ds-actions">' +
      btn('add', 'Add cabinet', 'plus') +
      (canEditStorage(model?.m) ? btn('storage', 'Edit shelves and drawers') : '') +
      btn('shopPacket', 'Shop packet', 'print', !data.parts.length && !p.parts.length ? 'disabled' : '') +
      btn('send', 'Send to cut plan', 'plan', 'class="primary" ' + (!data.parts.length ? 'disabled' : '')) +
      '</div></div>' +
      '<div class="ds-tabs">' +
      ['Drawing', 'Catalog', 'Materials', 'Documents']
        .map((v) => btn(v, v, '', 'aria-pressed="' + (page === v) + '"'))
        .join('') +
      '</div>' +
      (page === 'Drawing'
        ? gallery.featured() +
          '<div class="ds-work"><section class="ds-drawing"><div class="ds-toolbar">' +
          ico('undo', 'Undo', 'undo', !history.undo.length) +
          btn('redo', 'Redo', '', 'title="Redo" ' + (!history.redo.length ? 'disabled' : '')) +
          btn('roomEdit', 'Room setup', 'settings') +
          btn('feature', 'Add opening') +
          btn('roomPlan', 'Floor plan') +
          btn('fit', 'Fit view', 'expand') +
          btn('front', 'Front') +
          btn('side', 'Side') +
          btn('top', 'Top') +
          '</div><div class="ds-stage"><canvas tabindex="0" aria-label="3D cabinet drawing. Drag to orbit, scroll to zoom, Shift-drag to pan."></canvas></div>' +
          tools() +
          dimensionReadout +
          '<div class="ds-caption"><span>Drag to orbit · Scroll to zoom · Shift-drag to pan</span><span class="ds-readout" role="status"></span></div>' +
          '<div class="ds-cabinets"><div class="ds-catalog-heading"><h3>Items in drawing</h3>' +
          '<div class="ds-actions">' +
          btn('alignItems', 'Align items', '', data.modules.length < 2 ? 'disabled' : '') +
          btn('saveArrangement', 'Save arrangement', '', !data.modules.length ? 'disabled' : '') +
          '</div>' +
          '</div><div class="ds-list">' +
          data.modules
            .map(
              ({ m }) =>
                '<div class="ds-object ' +
                (m.id === selected ? 'selected' : '') +
                '"><button type="button" translate="no" data-module="' +
                esc(m.id) +
                '">' +
                icon('cabinet', 17) +
                '<span>' +
                esc(m.name) +
                '</span><small>' +
                [m.width, m.height, m.depth].map((v) => formatLength(v)).join(' × ') +
                ' ' +
                getUnits() +
                '</small></button><button data-hide="' +
                esc(m.id) +
                '" aria-label="Toggle visibility of ' +
                esc(m.name) +
                '">' +
                (modes.hidden.includes(m.id) ? 'Show' : 'Hide') +
                '</button></div>',
            )
            .join('') +
          '</div></div></section>' +
          '<aside class="ds-prop"><header><h2 translate="no">' +
          esc(model?.m.name ?? 'Design properties') +
          '</h2>' +
          (model ? ico('copy', 'Duplicate item', 'layers') + ico('delete', 'Remove item', 'trash') : '') +
          '</header>' +
          (model
            ? '<div class="ds-subtabs">' +
              ['Cabinet', 'Parts']
                .map((v) => toggle(v, v === 'Cabinet' ? 'Properties' : v, inspector === v))
                .join('') +
              btn('rotate', 'Rotate 90°') +
              btn('snap', 'Snap to run') +
              '</div>' +
              (inspector === 'Cabinet' ? props(model) : partsPanel(model))
            : '<p>Choose a design to see its dimensions, parts and materials.</p>') +
          '</aside></div>'
        : page === 'Catalog'
          ? gallery.page(catalogGroup, savedModules(), state.assemblyPresets, data.modules.length)
          : page === 'Materials'
            ? summary()
            : docs()) +
      (data.warnings.length
        ? '<details class="ds-warnings"><summary>' +
          data.warnings.length +
          ' design checks</summary><ul>' +
          [...new Set(data.warnings.map((w) => w.text))].map((s) => '<li>' + esc(s) + '</li>').join('') +
          '</ul></details>'
        : '') +
      materialList(state) +
      '</section>';
    if (page === 'Drawing') {
      if (openDetails.length)
        for (const d of el.querySelectorAll('#ds-props details'))
          d.open = openDetails.includes(d.dataset.section);
      view = createView(el.querySelector('canvas'), data, {
        ...modes,
        camera: cam,
        selected,
        part,
        component,
        onMeasure: note,
        onMove: (id, x, z) =>
          record(() => {
            const v = p.modules.find((m) => m.id === id);
            v.x = x;
            v.z = z;
            selected = id;
          }),
        onPick: (id, key, componentId) => {
          selected = id;
          part = key;
          component = componentId;
          inspector = key ? 'Parts' : 'Cabinet';
          draw();
        },
      });
      const form = el.querySelector('#ds-props');
      if (form) {
        savedFormValues = formValues(form);
        form.oninput = () => queuePreview(form);
        form.onsubmit = (e) => {
          e.preventDefault();
          updateFields(active());
        };
      }
      const select = el.querySelector('#ds-part');
      if (select)
        select.onchange = () => {
          part = select.value;
          component = null;
          draw();
        };
    }
  }
  function plan() {
    const r = data.room,
      drawSvg =
        '<svg data-floor-plan viewBox="-40 -40 ' +
        (r.width + 80) +
        ' ' +
        (r.depth + 80) +
        '" aria-label="Room footprint"><rect width="' +
        r.width +
        '" height="' +
        r.depth +
        '" fill="#f4f3e9" stroke="#526951" stroke-width="16"/>' +
        data.modules
          .slice()
          .sort((a, b) => a.m.y - b.m.y)
          .map(({ m }) => {
            const a = footprint(m);
            return (
              '<g tabindex="0" role="group" data-floor-item="' +
              esc(m.id) +
              '" aria-label="' +
              esc(m.name) +
              '" transform="translate(' +
              a.x +
              ' ' +
              a.z +
              ')"><rect width="' +
              a.width +
              '" height="' +
              a.depth +
              '" fill="' +
              esc(m.color) +
              '" fill-opacity="' +
              (m.y > 100 ? '0.65' : '1') +
              '" stroke="#526950" stroke-width="7"/><text x="15" y="85" font-size="66">' +
              esc(m.name) +
              '</text></g>'
            );
          })
          .join('') +
        r.features
          .map((f) => {
            const horizontal = ['back', 'front'].includes(f.wall),
              x = horizontal ? f.at : f.wall === 'left' ? 0 : r.width,
              z = horizontal ? (f.wall === 'back' ? 0 : r.depth) : f.at;
            return (
              '<line x1="' +
              x +
              '" y1="' +
              z +
              '" x2="' +
              (x + (horizontal ? f.width : 0)) +
              '" y2="' +
              (z + (horizontal ? 0 : f.width)) +
              '" stroke="#b26c43" stroke-width="40"/>'
            );
          })
          .join('') +
        '</svg>';
    const dialog = formDialog(
      'Floor plan',
      '<p>Drag items to move them. Use the arrow keys when an item has focus.</p>' +
        drawSvg +
        '<p>' +
        formatLength(r.width) +
        ' × ' +
        lengthWithUnit(r.depth) +
        ' · ceiling ' +
        lengthWithUnit(r.height) +
        '</p>' +
        r.features
          .map((f) =>
            chk(
              'remove-' + f.id,
              'Remove ' + f.kind + ' on ' + f.wall + ' wall at ' + lengthWithUnit(f.at),
              false,
            ),
          )
          .join(''),
      (f) => {
        if (pending.size || [...f.keys()].length)
          record(() => {
            for (const m of p.modules) if (pending.has(m.id)) Object.assign(m, pending.get(m.id));
            p.room.features = p.room.features.filter((x) => !f.has('remove-' + x.id));
          });
      },
      'Apply layout',
    );
    dialog.classList.add('ds-floor-dialog');
    const pending = attachFloorPlan(
      dialog,
      data.modules.map(({ m }) => m),
      r,
    );
  }

  function setNiche(m) {
    formDialog(
      'Fit to measured niche',
      grid(
        num('wf', 'Width at floor · mm', m.width, 150),
        num('wc', 'Width at ceiling · mm', m.width, 150),
        num('hl', 'Height at left · mm', m.height, 150),
        num('hr', 'Height at right · mm', m.height, 150),
        num('scribe', 'Side scribe allowance · mm', 15, 0, 200),
      ),
      (f) => {
        const v = fields(f, ['wf', 'wc', 'hl', 'hr', 'scribe']),
          minW = Math.min(v.wf, v.wc),
          maxW = Math.max(v.wf, v.wc);
        if (minW < v.scribe * 2 + 2 * m.thickness + 100) {
          msg(ctx, 'Scribe allowance leaves too little cabinet width.');
          return false;
        }
        record(() => {
          if (getUnits() === 'in') m.cutPrecision = 'exact';
          m.width = maxW;
          m.height = Math.min(v.hl, v.hr);
          m.fillLeft = v.scribe;
          m.fillRight = v.scribe + (maxW - minW);
          m.niche = v;
          m.endLeft = false;
          m.endRight = false;
        });
      },
    );
  }
  function setCutout(m) {
    const unit = buildProject({ modules: [m] });
    const top = unit.parts.find((p) => p.cutout) ?? unit.bought.find((p) => p.cutout);
    if (!top) {
      msg(ctx, 'Select a worktop material before setting a cutout.');
      return;
    }
    const c = top.cutout;
    formDialog(
      'Worktop cutout',
      grid(
        num('x', 'From left · mm', c.x),
        num('z', 'From back · mm', c.z),
        num('width', 'Width · mm', c.width, 1),
        num('depth', 'Depth · mm', c.depth, 1),
      ),
      (f) => {
        const v = fields(f, ['x', 'z', 'width', 'depth']);
        if (v.x + v.width > top.width + fitEpsilon || v.z + v.depth > top.height + fitEpsilon) {
          msg(ctx, 'Cutout must fit within the surface.');
          return false;
        }
        record(() => {
          m.cutout = v;
        });
      },
    );
  }
  function editColumn(m) {
    const columns = Array.from({ length: m.sections }, (_, i) => [String(i), 'Column ' + (i + 1)]);
    formDialog(
      'Choose a column',
      sel('col', 'Section', columns, '0'),
      (f) => {
        const ix = f.get('col'),
          c = m.cells?.[ix] ?? m;
        formDialog(
          'Column ' + (Number(ix) + 1),
          grid(
            num('shelves', 'Shelves', c.shelves, 0, 30),
            num('drawers', 'Drawers', c.drawers, 0, 20),
            chk('rail', 'Hanging rail', c.rail),
          ),
          (ff) => {
            record(() => {
              m.cells ??= {};
              m.cells[ix] = fields(ff, ['shelves', 'drawers'], ['rail']);
            });
          },
        );
      },
      'Edit column',
    );
  }
  function replaceBoard() {
    if (!data.boards.length) return;
    formDialog(
      'Replace board',
      grid(
        sel(
          'old',
          'Current board',
          data.boards.map((x) => x.material),
          data.boards[0].material,
        ),
        fld('new', 'Replacement', '', 'text', 'list="ds-materials" required'),
      ),
      (f) => {
        const old = f.get('old'),
          v = f.get('new').trim();
        if (!v) return false;
        record(() => {
          for (const { m: built, panels } of data.modules) {
            const m = p.modules.find((x) => x.id === built.id);
            for (const k of ['material', 'frontMaterial', 'backMaterial']) if (built[k] === old) m[k] = v;
            m.partSettings ??= {};
            for (const b of panels)
              if (b.material === old) m.partSettings[b.key] = { ...m.partSettings[b.key], material: v };
          }
        });
      },
    );
  }
  function currentDocs() {
    const q = (k) => el.querySelector('[name="' + k + '"]');
    language = q('lang').value;
    onlySelected = q('scope').checked;
    onlyDrilled = q('drilled').checked;
    groupDrill = q('group').checked;
    edgeDrill = q('edges').checked;
    p.docLanguage = language;
    ctx.save();
    if (!onlySelected) return data;
    return {
      ...data,
      parts: data.parts.filter((p) => p.moduleId === selected || p.moduleIds?.includes(selected)),
      modules: data.modules.filter((v) => v.m.id === selected),
      hardware: data.hardware.filter((item) => item.moduleId === selected),
    };
  }
  function savePng(c, suffix) {
    c.toBlob((b) => {
      if (b) saveFile(p, suffix, b, 'image/png');
      else msg(ctx, 'The browser could not create the image.');
    }, 'image/png');
  }
  el.oninput = (e) => {
    if (e.target.matches('[data-catalog-search]'))
      gallery.filter(el, e.target.value, catalogGroup, savedModules(), state.assemblyPresets);
  };
  el.onclick = (e) => {
    const target = e.target.closest('button');
    if (!target || !el.contains(target)) return;
    if (target.hasAttribute('data-storage-save')) {
      target.form.requestSubmit();
      return;
    }
    if (target.dataset.quantity) {
      const input = target.form.elements.namedItem(target.dataset.quantity);
      const delta = Number(target.dataset.step);
      const value = Math.min(
        Number(input.max),
        Math.max(Number(input.min), Number(input.value || 0) + delta),
      );
      input.value = String(value);
      queuePreview(target.form);
      return;
    }
    if (target.dataset.catalogPage) {
      gallery.turn(Number(target.dataset.catalogPage));
      draw();
      return;
    }
    if (target.dataset.catalogGroup) {
      gallery.reset();
      catalogGroup = target.dataset.catalogGroup;
      draw();
      return;
    }
    if (target.dataset.catalogItem) {
      addItem(target.dataset.catalogItem);
      return;
    }
    if (target.dataset.componentAction && active()?.type === 'custom') {
      componentAction(target.dataset.componentAction, active(), target.dataset.component, record, ctx.notify);
      return;
    }
    if (target.dataset.module) {
      selected = target.dataset.module;
      part = null;
      component = null;
      inspector = 'Cabinet';
      draw();
      return;
    }
    if (target.dataset.hide) {
      const id = target.dataset.hide;
      modes.hidden = modes.hidden.includes(id) ? modes.hidden.filter((x) => x !== id) : [...modes.hidden, id];
      draw();
      return;
    }
    const action = target.dataset.d;
    if (!action) return;
    const m = active();
    if (
      action === 'pantryDrawers' ||
      (action === 'open' && p.modules.some((m) => isStoragePantry(m.type) || m.drawersBehindDoors))
    ) {
      if (action === 'pantryDrawers') {
        modes.pantryDrawers = !modes.pantryDrawers || !modes.open;
        if (modes.pantryDrawers) modes.open = true;
      } else {
        modes.open = !modes.open;
        if (!modes.open) modes.pantryDrawers = false;
      }
      el.querySelector('[data-d=open]')?.setAttribute('aria-pressed', String(modes.open));
      el.querySelector('[data-d=pantryDrawers]')?.setAttribute('aria-pressed', String(modes.pantryDrawers));
      view.change({ open: modes.open, pantryDrawers: modes.pantryDrawers });
      return;
    }
    if (Object.hasOwn(modes, action) && action !== 'hidden') {
      modes[action] = !modes[action];
      target.setAttribute('aria-pressed', String(modes[action]));
      view.change({ [action]: modes[action] });
      note(action === 'measure' && modes.measure ? 'Choose two corners' : '');
      return;
    }
    if (['Drawing', 'Catalog', 'Materials', 'Documents'].includes(action)) {
      page = action;
      draw();
      return;
    }
    if (['Cabinet', 'Parts'].includes(action)) {
      inspector = action;
      if (action === 'Parts' && !part) part = data.modules.find((m) => m.m.id === selected)?.panels[0]?.id;
      draw();
      return;
    }
    try {
      switch (action) {
        case 'storage': {
          if (page !== 'Drawing' || inspector !== 'Cabinet') {
            page = 'Drawing';
            inspector = 'Cabinet';
            part = null;
            draw();
          }
          if (m.doors > 0 && !m.doorsDeferred && !modes.open) {
            modes.open = true;
            view.change({ open: true });
            el.querySelector('[data-d=open]')?.setAttribute('aria-pressed', 'true');
          }
          const details = el.querySelector('[data-section="Shelves and drawers"]');
          if (details) {
            details.open = true;
            details.scrollIntoView({ block: 'center' });
            details.querySelector('input[name=shelves]').focus({ preventScroll: true });
          }
          return;
        }
        case 'alignItems':
          return alignDialog();
        case 'saveArrangement':
          return saveArrangement();
        case 'add':
          return addDialog();
        case 'undo':
        case 'redo':
          return travel(action);
        case 'roomEdit':
          return roomDialog();
        case 'feature':
          return roomFeature();
        case 'roomPlan':
          return plan();
        case 'send':
          return withAppliedDimensions(() => ctx.onParts(reviewCutList(p, data).rows));
        case 'fit':
          return view.reset();
        case 'front':
        case 'side':
        case 'top':
          Object.assign(view.cam, {
            yaw: action === 'side' ? -Math.PI / 2 : 0,
            pitch: action === 'top' ? Math.PI / 2 : 0,
            dx: 0,
            dy: 0,
            zoom: 1,
          });
          return view.paint();
        case 'layers': {
          const groups = [...new Set(data.modules.flatMap((v) => v.solids.map((s) => s.kind ?? 'case')))];
          return formDialog(
            'Visible layers',
            groups.map((k) => chk(k, k, !modes.hiddenLayers.includes(k))).join(''),
            (f) => {
              modes.hiddenLayers = groups.filter((k) => !f.has(k));
              view.change({ hiddenLayers: modes.hiddenLayers });
            },
            'Apply',
          );
        }
        case 'photoExport': {
          return formDialog(
            'Export presentation',
            grid(
              sel('format', 'Format', ['Current frame', 'Landscape 4:3', 'Portrait 3:4'], 'Current frame'),
              chk('brand', 'Include workshop letterhead and contact', true),
              fld('note', 'Caption', p.name, 'text', 'maxlength="160"'),
            ),
            async (f) => {
              const was = modes.photo;
              view.change({ photo: true });
              const src = view.image();
              view.change({ photo: was });
              const portrait = f.get('format') === 'Portrait 3:4',
                landscape = f.get('format') === 'Landscape 4:3',
                brand = f.has('brand'),
                terms = state.terms ?? {};
              const c = document.createElement('canvas');
              c.width = portrait ? 2100 : landscape ? 2800 : src.width;
              c.height = portrait ? 2800 : landscape ? 2100 : src.height;
              const g = c.getContext('2d');
              g.fillStyle = '#f3f1e9';
              g.fillRect(0, 0, c.width, c.height);
              const line = brand ? Math.round(c.height * 0.08) : 0,
                cap = f.get('note').trim(),
                footer = brand || cap ? Math.round(c.height * 0.075) : 0,
                roomH = c.height - line - footer,
                ratio = Math.min(c.width / src.width, roomH / src.height);
              g.drawImage(
                src,
                (c.width - src.width * ratio) / 2,
                line + (roomH - src.height * ratio) / 2,
                src.width * ratio,
                src.height * ratio,
              );
              g.fillStyle = '#fff';
              g.fillRect(0, 0, c.width, line);
              g.fillRect(0, c.height - footer, c.width, footer);
              const margin = c.width * 0.035;
              g.fillStyle = '#29483a';
              g.textBaseline = 'middle';
              g.font = '600 ' + Math.max(20, Math.round(line * 0.36)) + 'px sans-serif';
              if (brand) {
                g.fillText(terms.name || 'Cubbie3D', margin, line / 2, c.width * 0.73);
                if (/^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/=]+$/i.test(terms.logo ?? '')) {
                  const logo = new Image();
                  logo.src = terms.logo;
                  try {
                    await logo.decode();
                    const scale = Math.min((c.width * 0.16) / logo.width, (line * 0.78) / logo.height);
                    g.drawImage(
                      logo,
                      c.width - margin - logo.width * scale,
                      (line - logo.height * scale) / 2,
                      logo.width * scale,
                      logo.height * scale,
                    );
                  } catch {
                    /* A malformed saved logo does not prevent image export. */
                  }
                }
              }
              const contact = brand
                ? [terms.address, terms.phone, terms.email].filter(Boolean).join(' · ')
                : '';
              g.font = '500 ' + Math.max(18, Math.round(footer * 0.27)) + 'px sans-serif';
              g.fillText(cap, margin, c.height - footer * (contact ? 0.66 : 0.5), c.width - 2 * margin);
              if (contact) {
                g.font = Math.max(16, Math.round(footer * 0.21)) + 'px sans-serif';
                g.fillText(contact, margin, c.height - footer * 0.28, c.width - 2 * margin);
              }
              savePng(c, 'presentation.png');
            },
            'Save PNG',
          );
        }
        case 'copy':
          if (p.modules.length >= 150) return msg(ctx, 'A local project can contain up to 150 items.');
          return record(() => {
            const v = { ...copy(m), id: uid(), x: nextX(), name: m.name + ' copy' };
            p.modules.push(v);
            selected = v.id;
          });
        case 'delete':
          return record(() => {
            p.modules = p.modules.filter((x) => x.id !== selected);
            selected = p.modules[0]?.id;
            part = null;
          });
        case 'rotate':
          return record(() => {
            m.angle = (Number(m.angle || 0) + 90) % 360;
          });
        case 'snap':
          return record(() => {
            const others = data.modules.filter((x) => x.m.id !== selected);
            if (!others.length) {
              m.x = 0;
              m.z = 0;
              return;
            }
            const near = others.sort(
              (a, b) => Math.hypot(a.m.x - m.x, a.m.z - m.z) - Math.hypot(b.m.x - m.x, b.m.z - m.z),
            )[0].m;
            const a = footprint(near);
            m.x = near.x + a.width;
            m.z = near.z;
          });
        case 'editpart':
          return editPanel(m);
        case 'niche':
          return setNiche(m);
        case 'cell':
          return editColumn(m);
        case 'cutout':
          return setCutout(m);
        case 'preset':
          if (state.cabinetPresets.length >= 1000)
            return msg(ctx, 'The preset library has reached its 1,000-entry limit.');
          return formDialog(
            'Save cabinet preset',
            fld('label', 'Preset name', m.name, 'text', 'required maxlength="100"'),
            (f) => {
              const label = f.get('label').trim();
              if (!label) {
                msg(ctx, 'Enter a preset name.');
                return false;
              }
              state.cabinetPresets.push({ id: uid(), name: label, module: copy(m) });
              ctx.save();
              msg(ctx, 'Preset saved to this workspace');
            },
            'Save preset',
          );
        case 'swap':
          return replaceBoard();
        case 'shopPacket':
          return withAppliedDimensions(() => ctx.printShopPacket());
        case 'drill': {
          const d = currentDocs();
          return printSheet(
            'Drilling cards',
            drillingHtml(p, d, {
              lang: language,
              rows: workshopRows(p, data),
              group: groupDrill,
              onlyDrilled,
              includeEdge: edgeDrill,
            }),
            language,
          );
        }
        case 'stone': {
          language = el.querySelector('[name="lang"]').value;
          return printSheet('Stone order', stoneHtml(p, data, language), language);
        }
        case 'svg':
        case 'dxf': {
          const id = el.querySelector('[name="router"]').value,
            b = data.parts.find((x) => x.id === id),
            input = el.querySelector('[name="strip"]');
          if (!input.reportValidity()) return;
          saveFile(
            p,
            'router-' + b.key + '.' + action,
            routerFile(b, action, readLengthInput(input)),
            action === 'svg' ? 'image/svg+xml' : 'application/dxf',
          );
          return;
        }
        case 'elevation':
        case 'elevationpng': {
          const a = Number(el.querySelector('[name="wall"]').value),
            s = elevationSvg(p, data, a, el.querySelector('[name="annotation"]').value);
          if (action === 'elevation') return saveFile(p, 'elevation-' + a + '.svg', s, 'image/svg+xml');
          const image = new Image();
          const url = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
          image.onload = () => {
            const c = document.createElement('canvas');
            const dim = new DOMParser()
              .parseFromString(s, 'image/svg+xml')
              .documentElement.getAttribute('viewBox')
              .split(' ')
              .map(Number);
            const sf = 2400 / Math.max(dim[2], dim[3]);
            c.width = Math.round(dim[2] * sf);
            c.height = Math.round(dim[3] * sf);
            c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url);
            savePng(c, 'elevation-' + a + '.png');
          };
          image.onerror = () => {
            URL.revokeObjectURL(url);
            msg(ctx, 'The browser could not render the elevation.');
          };
          image.src = url;
          return;
        }
      }
    } catch (error) {
      msg(ctx, error.message);
    }
  };
  const shortcut = (e) => {
    if (!el.isConnected) {
      window.removeEventListener('keydown', shortcut);
      return;
    }
    if (
      !document.querySelector('dialog[open]') &&
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === 'z' &&
      !/input|textarea|select/i.test(e.target.tagName)
    ) {
      e.preventDefault();
      travel(e.shiftKey ? 'redo' : 'undo');
    }
  };
  window.addEventListener('keydown', shortcut);
  draw();
  function cleanup() {
    cancelAnimationFrame(previewFrame);
    view?.dispose();
    el.onclick = null;
    window.removeEventListener('keydown', shortcut);
  }
  cleanup.refreshUnits = () => {
    const drafts = new Map();
    for (const input of el.querySelectorAll('input[name],select[name],textarea[name]')) {
      if (input.dataset.length) {
        if (input.value === input.defaultValue && !input.dataset.unitDraft) continue;
        try {
          drafts.set(input.name, { mm: readLengthInput(input) });
        } catch (error) {
          if (input.closest('details')) input.closest('details').open = true;
          input.setCustomValidity(error.message);
          input.addEventListener('input', () => input.setCustomValidity(''), { once: true });
          input.reportValidity();
          return false;
        }
      } else drafts.set(input.name, { value: input.value, checked: input.checked });
    }
    draw();
    for (const input of el.querySelectorAll('input[name],select[name],textarea[name]')) {
      const draft = drafts.get(input.name);
      if (!draft) continue;
      if (Object.hasOwn(draft, 'mm')) {
        input.value = input.defaultValue = formatLength(draft.mm);
        input.dataset.mm = draft.mm;
        input.dataset.unitDraft = 'true';
      } else {
        input.value = draft.value;
        if (input.type === 'checkbox') input.checked = draft.checked;
      }
    }
    const form = el.querySelector('#ds-props');
    if (form && drafts.size) queuePreview(form);
    note('Dimensions in ' + (getUnits() === 'in' ? 'inches' : 'millimetres'));
    return true;
  };
  return cleanup;
}
