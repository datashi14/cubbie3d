import { esc, formDialog, uid } from '../ui.js';
import { formatLength, getUnits, lengthInput } from '../units.js';
import { checkComponents, panelPlanes } from './custom.js';

export function componentList(m) {
  const unit = getUnits();
  return (
    '<section class="custom-components"><h3>Custom panels</h3>' +
    m.components
      .map(
        (c) =>
          '<div class="component-entry"><div><strong>' +
          esc(c.name) +
          '</strong><small>' +
          panelPlanes[c.plane] +
          ' · ' +
          formatLength(c.length) +
          ' × ' +
          formatLength(c.breadth) +
          ' ' +
          unit +
          '</small></div><div>' +
          ['edit', 'copy', 'remove']
            .map(
              (action) =>
                '<button type="button" data-component="' +
                esc(c.id) +
                '" data-component-action="' +
                action +
                '" aria-label="' +
                action +
                ' ' +
                esc(c.name) +
                '">' +
                { edit: 'Edit', copy: 'Copy', remove: 'Remove' }[action] +
                '</button>',
            )
            .join('') +
          '</div></div>',
      )
      .join('') +
    '<button type="button" data-component-action="add">Add panel</button></section>'
  );
}

export function componentAction(action, m, id, record, notify) {
  const components = m.components;
  const c = components.find((v) => v.id === id);
  if (!c && action !== 'add') return;
  if (action === 'remove') {
    record(() => {
      m.components = components.filter((v) => v.id !== id);
      delete m.partSettings?.['component-' + id];
    });
    return;
  }
  if (action !== 'edit' && components.length >= 150)
    return notify('A custom piece supports up to 150 panels.');
  if (action === 'copy') {
    const newId = uid();
    record(() => {
      components.push({ ...c, id: newId, name: c.name.slice(0, 120) + ' copy' });
      if (m.partSettings?.['component-' + id])
        m.partSettings['component-' + newId] = structuredClone(m.partSettings['component-' + id]);
    });
    return;
  }
  const item = c || {
    id: uid(),
    name: 'Shelf',
    plane: 'xz',
    length: m.width,
    breadth: m.depth,
    x: 0,
    y: 0,
    z: 0,
  };
  const field = (key, label, min, max, required = true) =>
    '<label>' +
    label +
    ' (' +
    getUnits() +
    ')' +
    lengthInput(key, item[key], { min, max, required }) +
    '</label>';
  formDialog(
    c ? 'Edit panel' : 'Add panel',
    '<div class="ds-formgrid"><label>Panel name<input name="name" required maxlength="128" value="' +
      esc(item.name) +
      '"></label>' +
      '<label>Orientation<select name="plane">' +
      Object.entries(panelPlanes)
        .map(
          ([key, label]) =>
            '<option value="' +
            key +
            '" ' +
            (key === item.plane ? 'selected' : '') +
            '>' +
            label +
            '</option>',
        )
        .join('') +
      '</select></label>' +
      field('length', 'Face length', 1, 12000) +
      field('breadth', 'Face width', 1, 12000) +
      field('thickness', 'Thickness override', 1, 150, false) +
      '<label>Material override<input name="material" maxlength="128" list="ds-materials" placeholder="Use piece material" value="' +
      esc(item.material || '') +
      '"></label>' +
      field('x', 'From left', -12000, 12000) +
      field('y', 'From floor', -12000, 12000) +
      field('z', 'From back', -12000, 12000) +
      '</div>',
    (f) => {
      const panel = { id: item.id, name: f.get('name').trim(), plane: f.get('plane') };
      for (const key of ['length', 'breadth', 'x', 'y', 'z']) panel[key] = Number(f.get(key));
      if (f.get('thickness')) panel.thickness = Number(f.get('thickness'));
      if (f.get('material').trim()) panel.material = f.get('material').trim();
      const result = c ? components.map((v) => (v === c ? panel : v)) : [...components, panel];
      try {
        checkComponents(result);
      } catch (e) {
        notify(e.message);
        return false;
      }
      record(() => (m.components = result));
    },
    c ? 'Save panel' : 'Add panel',
  );
}
