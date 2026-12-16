import {
  getUnits,
  formatLength,
  lengthWithUnit,
  distanceValue,
  distanceUnit,
  lengthInput,
  lengthFormData,
} from './units.js';
import { icon, esc, formDialog, uid, download, partCode } from './ui.js';
import { buildProject } from './designer/model.js';
import { cutListChanges, editCutRow, reviewCutList } from './cut-list.js';
import { maxPlanPieces } from './optimizer.js';
export const colors = [
  '#a9c6a8',
  '#e9ce93',
  '#b6d4c3',
  '#c1cba0',
  '#d8ad88',
  '#a8c7cd',
  '#c7b5cb',
  '#b4c399',
];
const num = (n) => Number(Number(n).toFixed(1)).toLocaleString();
const btn = (id, i, t, k = '') => `<button type="button" id="${id}" class="${k}">${icon(i)}${t}</button>`;
export function drawSheet(sh, rows, selected, marks = [], sheetIndex = 0, showPasses = false) {
  if (!sh)
    return '<div class="empty-map">Add a part that fits the selected sheet to see its cutting layout.</div>';
  const W = 920,
    H = Math.min(540, Math.max(210, (sh.height / sh.width) * W)),
    scale = Math.min(W / sh.width, H / sh.height),
    w = sh.width * scale,
    h = sh.height * scale;
  const x0 = (W - w) / 2 + 38,
    y0 = 33;
  const id = 's' + sheetIndex;
  const offcuts = sh.offcuts
    .map((r, i) => {
      const key = offcutKey(sh, r, sheetIndex),
        kept = marks.includes(key);
      if (r.width * scale < 2 || r.height * scale < 2) return '';
      return `<g class="offcut" data-off="${i}" role="button" tabindex="0" aria-label="Keep offcut ${formatLength(r.width)} by ${formatLength(r.height)} ${getUnits()}"><title>${kept ? 'Release' : 'Keep'} offcut · ${formatLength(r.width)} × ${formatLength(r.height)} ${getUnits()}</title><rect x="${x0 + r.x * scale}" y="${y0 + r.y * scale}" width="${r.width * scale}" height="${r.height * scale}" fill="url(#${kept ? 'keep' : 'hatch'}${id})"/>${r.width * scale > 90 && r.height * scale > 28 ? `<text x="${x0 + (r.x + r.width / 2) * scale}" y="${y0 + (r.y + r.height / 2) * scale + 4}" text-anchor="middle" fill="#68766b" font-size="13">${kept ? 'Reserved' : 'Offcut'} · ${formatLength(r.width)} × ${formatLength(r.height)}</text>` : ''}</g>`;
    })
    .join('');
  const pieces = sh.placements
    .map((p, i) => {
      const x = x0 + p.x * scale,
        y = y0 + p.y * scale,
        pw = p.width * scale,
        ph = p.height * scale,
        j = rows.findIndex((r) => r.id === p.id),
        fill = colors[(j + colors.length) % colors.length],
        sel = p.id === selected;
      const lines = [
        [x, y, x + pw, y],
        [x + pw, y, x + pw, y + ph],
        [x, y + ph, x + pw, y + ph],
        [x, y, x, y + ph],
      ];
      return `<g data-pick="${esc(p.id)}" class="map-piece" role="button" tabindex="0" aria-label="${esc(p.name)} ${formatLength(p.width)} by ${formatLength(p.height)}"><title>${esc(p.name)} · ${formatLength(p.width)} × ${formatLength(p.height)} ${getUnits()}</title><clipPath id="clip${id}-${i}"><rect x="${x + 2}" y="${y + 2}" width="${Math.max(0, pw - 4)}" height="${Math.max(0, ph - 4)}"/></clipPath><rect x="${x}" y="${y}" width="${pw}" height="${ph}" fill="${fill}" stroke="${sel ? '#174e40' : '#647665'}" stroke-width="${sel ? 3 : 1.4}"/><g clip-path="url(#clip${id}-${i})"><rect x="${x}" y="${y}" width="${pw}" height="${ph}" fill="url(#grain${id})"/>${pw > 33 && ph > 22 ? `<text x="${x + 11}" y="${y + 21}" fill="#253f33" font-weight="700" font-size="14">${partCode(rows, p.id)}</text>` : ''}${pw > 83 && ph > 46 ? `<text x="${x + 11}" y="${y + 41}" fill="#3a4a3e" font-size="14">${esc(p.name)}</text>` : ''}${pw > 82 && ph > 71 ? `<text x="${x + 11}" y="${y + ph - 11}" fill="#465246" font-size="12">${formatLength(p.width)} × ${formatLength(p.height)}</text>` : ''}</g>${lines.map(([x1, y1, x2, y2], k) => (p.edges[k] ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#a56526" stroke-width="2.7"/>` : '')).join('')}</g>`;
    })
    .join('');
  const sawPasses = showPasses
    ? sh.passes
        .map((pass, i) => {
          const x1 = x0 + (pass.axis === 'X' ? pass.at : pass.from) * scale;
          const x2 = x0 + (pass.axis === 'X' ? pass.at : pass.to) * scale;
          const y1 = y0 + (pass.axis === 'X' ? pass.from : pass.at) * scale;
          const y2 = y0 + (pass.axis === 'X' ? pass.to : pass.at) * scale;
          return (
            '<g><line x1="' +
            x1 +
            '" x2="' +
            x2 +
            '" y1="' +
            y1 +
            '" y2="' +
            y2 +
            '" stroke="#193f69" stroke-width="1.5" stroke-dasharray="4 2"/><text x="' +
            ((x1 + x2) / 2 + 3) +
            '" y="' +
            ((y1 + y2) / 2 - 3) +
            '" font-size="10" fill="#193f69">' +
            (i + 1) +
            '</text></g>'
          );
        })
        .join('')
    : '';
  return `<svg class="sheet-drawing" viewBox="0 0 985 ${h + 62}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="${blankType(sh)} ${sheetIndex + 1} cutting layout"><defs><pattern id="hatch${id}" patternUnits="userSpaceOnUse" width="9" height="9"><rect width="9" height="9" fill="#e9ece2"/><path d="m-2 2 4-4m-2 11 9-9m-2 11 4-4" stroke="#c6cbbd" stroke-width="1"/></pattern><pattern id="keep${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#d7eace"/><path d="m0 8 8-8m-8 0 8 8" stroke="#95ad94"/></pattern><pattern id="grain${id}" width="210" height="69" patternUnits="userSpaceOnUse" patternTransform="rotate(-1)"><g stroke="#594b36" opacity=".12" fill="none" stroke-width=".7"><path d="M-5 9Q30 4 66 9T130 8T215 10 M-5 15Q26 11 75 17T151 17T215 15 M-5 38Q25 42 58 34T135 30T215 38 M-5 42Q22 45 64 38T145 35T215 42 M-5 59Q48 63 104 56T215 59"/></g></pattern></defs><g stroke="#83918a" stroke-width="1"><path d="M${x0} 17H${x0 + w} M${x0} 12v10 M${x0 + w} 12v10 M${x0 - 15} ${y0}v${h} M${x0 - 20} ${y0}h10 M${x0 - 20} ${y0 + h}h10"/></g><g fill="#4a5e53" text-anchor="middle" font-size="14" font-family="monospace"><rect fill="#f3f5ee" x="${x0 + w / 2 - 48}" y="5" width="96" height="20"/><text x="${x0 + w / 2}" y="21">${lengthWithUnit(sh.width)}</text><g transform="translate(${x0 - 16} ${y0 + h / 2}) rotate(-90)"><rect x="-46" y="-11" width="92" height="21" fill="#f3f5ee"/><text y="5">${lengthWithUnit(sh.height)}</text></g></g><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#e4e6d9" stroke="#546354" stroke-width="2"/>${offcuts}${pieces}${sawPasses}</svg>`;
}
function offcutKey(s, r, i) {
  return [i, s.material, s.thickness, s.width, s.height, r.x, r.y, r.width, r.height].join('|');
}
export function editPart(ctx, row) {
  const p = row ?? {
    name: '',
    width: 600,
    height: 300,
    qty: 1,
    material: ctx.project.settings.material,
    edges: [],
    rotate: ctx.project.settings.grain !== 'length',
    thickness: ctx.project.settings.thickness,
    band: ctx.project.settings.band,
  };
  const dialog = formDialog(
    row ? 'Edit part' : 'Add part',
    `<label>Part name<input name="name" value="${esc(p.name)}" placeholder="e.g. Adjustable shelf" required maxlength="100" autofocus></label><div class="field-pair"><label>Length (${getUnits()})${lengthInput('width', p.width, { min: 1, max: 100000 })}</label><label>Width (${getUnits()})${lengthInput('height', p.height, { min: 1, max: 100000 })}</label></div><div class="field-pair"><label>Quantity<input name="qty" type="number" min="1" max="500" value="${p.qty}" required></label><label>Material<input name="material" maxlength="100" value="${esc(p.material)}" required></label></div><label>Board thickness (${getUnits()})${lengthInput('thickness', p.thickness || '', { min: 0.1, max: 1000, required: false, placeholder: 'Optional' })}</label><fieldset><legend>Edge banding</legend><div class="band-fields">${['Top', 'Right', 'Bottom', 'Left'].map((n, i) => `<label><input type="checkbox" name="e${i}" ${p.edges?.[i] ? 'checked' : ''}>${n}</label><input name="band${i}" aria-label="${n} band material" maxlength="100" value="${esc(p.edgeBands?.[i] || p.band || '')}" placeholder="Band material">`).join('')}</div></fieldset><label>Shop note<input name="note" maxlength="500" value="${esc(p.note || '')}"></label><label class="checkrow"><input name="rotate" type="checkbox" ${p.rotate ? 'checked' : ''}>Allow 90° rotation</label>`,
    (f) => {
      const data = {
        ...p,
        id: p.id || uid(),
        name: f.get('name').trim(),
        width: +f.get('width'),
        height: +f.get('height'),
        qty: +f.get('qty'),
        material: f.get('material').trim(),
        rotate: f.has('rotate'),
        edges: [0, 1, 2, 3].map((i) => f.has('e' + i)),
      };
      data.thickness = Number(f.get('thickness')) || 0;
      data.edgeBands = [0, 1, 2, 3].map((i) => String(f.get('band' + i) || '').trim());
      data.note = String(f.get('note') || '').trim();
      if (!data.name || !data.material) return false;
      const total = ctx.project.parts.reduce((sum, part) => sum + Number(part.qty ?? 1), 0);
      const nextTotal = total - (row ? Number(row.qty ?? 1) : 0) + data.qty;
      if (nextTotal > Math.max(maxPlanPieces, total)) {
        quantity.setCustomValidity('A cut plan supports up to 1,000 pieces. Reduce quantities or split the project.');
        quantity.reportValidity();
        return false;
      }
      if (row) {
        const changes = { ...data };
        delete changes.plannerOverrides;
        if (data.rotate === row.rotate) delete changes.rotate;
        if (data.material === row.material) delete changes.material;
        if (data.edges.every((value, i) => value === Boolean(row.edges?.[i]))) delete changes.edges;
        editCutRow(row, changes);
      } else ctx.project.parts.push(data);
      ctx.save();
      ctx.refresh();
    },
    row ? 'Save changes' : 'Add part',
  );
  const quantity = dialog.querySelector('[name="qty"]');
  quantity.oninput = () => quantity.setCustomValidity('');
}
const blankType = (sheet) => (sheet.stockKind === 'offcut' ? 'Offcut' : 'Sheet');
const blankLabel = (sheet, index) => blankType(sheet) + ' ' + String(index + 1).padStart(2, '0');
const supplyTotals = (plan) =>
  plan.newSheets +
  ' new · ' +
  (plan.fullSheets - plan.newSheets) +
  ' from full-sheet stock · ' +
  plan.offcutsUsed +
  (plan.offcutsUsed === 1 ? ' offcut' : ' offcuts');

function materialSupply(plan) {
  const groups = new Map();
  for (const sheet of plan.sheets) {
    const key = JSON.stringify([sheet.material, sheet.thickness]);
    const group = groups.get(key) ?? {
      material: sheet.material,
      thickness: sheet.thickness,
      newSheets: 0,
      stockSheets: 0,
      offcuts: 0,
    };
    if (sheet.stockKind === 'offcut') group.offcuts++;
    else if (sheet.stockId) group.stockSheets++;
    else group.newSheets++;
    groups.set(key, group);
  }
  if (!groups.size) return '';
  return (
    '<section class="panel supply-panel"><header class="panel-head"><h2>Material required</h2></header>' +
    '<div class="scroll"><table><thead><tr><th>Material</th><th>Thickness</th><th>New sheets</th><th>Full sheets from stock</th><th>Offcuts from stock</th></tr></thead><tbody>' +
    [...groups.values()]
      .map(
        (v) =>
          '<tr><td>' +
          esc(v.material) +
          '</td><td>' +
          (v.thickness ? lengthWithUnit(v.thickness) : 'Any') +
          '</td><td>' +
          v.newSheets +
          '</td><td>' +
          v.stockSheets +
          '</td><td>' +
          v.offcuts +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table></div></section>'
  );
}
function smallerBlank(sheet, trim) {
  if (!sheet || sheet.stockId) return '';
  const width = Math.ceil(Math.max(...sheet.placements.map((p) => p.x + p.width)) + trim);
  const height = Math.ceil(Math.max(...sheet.placements.map((p) => p.y + p.height)) + trim);
  if (width * height >= sheet.width * sheet.height * 0.75) return '';
  return (
    'A matching offcut at least ' +
    formatLength(width) +
    ' × ' +
    lengthWithUnit(height) +
    ' fits this layout.'
  );
}
export function printPlan(ctx) {
  const p = ctx.project,
    plan = ctx.getPlan(),
    out = document.getElementById('print-area');
  out.innerHTML = `<section><h1>${esc(p.name)}</h1><h2>Cutting plan</h2><p>${plan.placed} placed · ${supplyTotals(plan)} · ${distanceValue(plan.cutLength)} ${distanceUnit()} of internal cuts · ${distanceValue(plan.edgeLength)} ${distanceUnit()} edge banding</p>${materialSupply(plan)}<table><thead><tr><th>Part</th><th>Material</th><th>Size (${getUnits()})</th><th>Qty</th><th>Banded edges</th><th>Finish and notes</th></tr></thead><tbody>${p.parts
    .map(
      (r) =>
        `<tr><td>${esc(r.name)}</td><td>${esc(r.material)}</td><td>${formatLength(r.width)} × ${formatLength(r.height)}</td><td>${r.qty}</td><td>${
          (r.edges || [])
            .map((on, k) =>
              on
                ? ['top', 'right', 'bottom', 'left'][k] +
                  (r.edgeBands?.[k] || r.band ? ' (' + esc(r.edgeBands?.[k] || r.band) + ')' : '')
                : '',
            )
            .filter(Boolean)
            .join(', ') || '—'
        }</td><td>${esc([r.paint?.ral ? 'RAL ' + r.paint.ral + ' ' + (r.paint.sheen || '') : '', r.note].filter(Boolean).join(' · '))}</td></tr>`,
    )
    .join(
      '',
    )}</tbody></table>${plan.unplaced.length || plan.invalid.length ? `<p>Unplaced or invalid: ${[...new Set([...plan.unplaced, ...plan.invalid].map((r) => r.name))].map(esc).join(', ')}</p>` : ''}</section>${plan.sheets
    .map(
      (s, i) =>
        `<section><h2>${blankLabel(s, i)} · ${esc(s.material)}</h2>${drawSheet(s, p.parts, null, p.keptOffcuts, i)}<p>Requested offcuts: ${
          s.offcuts
            .filter((o) => p.keptOffcuts?.includes(offcutKey(s, o, i)))
            .map((o) => formatLength(o.width) + ' × ' + lengthWithUnit(o.height))
            .join(', ') || 'None'
        }</p></section>`,
    )
    .join('')}`;
  document.body.classList.add('print-plan');
  window.print();
  document.body.classList.remove('print-plan');
}
export function mountPlanner(el, ctx) {
  const p = ctx.project;
  let idx = 0,
    selected = null;
  const render = () => {
    const plan = ctx.getPlan(),
      s = p.settings,
      rows = p.parts,
      sh = plan.sheets[idx] ?? plan.sheets[0];
    const review = reviewCutList(p, buildProject(p));
    idx = Math.max(0, plan.sheets.indexOf(sh));
    const alternative = smallerBlank(sh, Number(s.margin ?? 10));
    const metric = (i, t, v, u, sub) =>
      `<div class="metric"><div class="metric-label">${icon(i, 16)}${t}</div><div class="metric-value">${v}<small>${u}</small></div><div class="metric-note">${sub}</div></div>`;
    el.innerHTML = `<div class="page-title"><div><div class="project-tag">${icon('folder', 15)}${esc(p.name)}</div><h1>Cut planner</h1><p>Arrange parts, compare yields, and prepare your cutting sheets.</p></div><div class="actions">${btn('drilling-cards', 'print', 'Drilling cards')}${btn('shop-packet', 'print', 'Shop packet')}${btn('print', 'print', 'Print plan')}${btn('add', 'plus', 'Add part', 'primary')}</div></div>
 <div class="metrics">${metric('ring', 'Material yield', num(plan.utilization), '%', plan.placed + ' of ' + plan.count + ' pieces placed')}${metric('layers', 'Full sheets used', plan.fullSheets, '', supplyTotals(plan))}${metric('ruler', 'Cut length', distanceValue(plan.cutLength), distanceUnit(), distanceValue(plan.edgeLength) + ' ' + distanceUnit() + ' of edge banding')}</div>
 ${review.stale ? `<div class="warning" role="alert">${icon('info')}Cut list is out of date. ${cutListChanges(review)} design rows. Update before exporting. <button type="button" id="update-cut-list">Update cut list</button></div>` : ''}
 ${plan.invalid.length || plan.unplaced.length ? `<div class="warning" role="alert">${icon('info')}Check these parts: ${esc([...new Set([...plan.invalid, ...plan.unplaced].map((r) => r.name))].join(', '))}. Verify size, quantity, rotation, and available stock.</div>` : ''}
 <div class="plan-grid"><section class="panel map-panel"><header class="panel-head"><div><span class="panel-icon">${icon('plan', 17)}</span><h2>Cutting layout</h2></div><button class="icon-btn" id="enlarge" title="Enlarge layout" aria-label="Enlarge layout">${icon('expand', 16)}</button></header><div class="canvas-top"><select id="sheet" aria-label="Current sheet or offcut">${plan.sheets.map((sheet, i) => `<option value="${i}" ${i === idx ? 'selected' : ''}>${blankLabel(sheet, i)} · ${esc(sheet.material)}${sheet.thickness ? ' · ' + lengthWithUnit(sheet.thickness) : ''}</option>`).join('') || '<option>No sheets</option>'}</select>${sh?.stockName ? '<span>' + esc(sh.stockName) + '</span>' : ''}</div><div class="canvas" id="drawing">${drawSheet(sh, rows, selected, p.keptOffcuts, idx)}</div><div class="legend"><span><i class="key cut"></i>Part</span><span><i class="key off"></i>Offcut</span><span><i class="key band"></i>Edge banding</span><span class="unit">${getUnits()}</span></div>${alternative ? '<p class="blank-tip">' + esc(alternative) + '</p>' : ''}</section>
 <section class="panel settings-panel"><header class="panel-head"><div><span class="panel-icon">${icon('tune', 17)}</span><h2>Sheet setup</h2></div></header><form id="setup"><label>Material<input name="material" value="${esc(s.material)}" required maxlength="100"></label><div class="field-pair"><label>Length <small>${getUnits()}</small>${lengthInput('width', s.width, { min: 1, max: 100000 })}</label><label>Width <small>${getUnits()}</small>${lengthInput('height', s.height, { min: 1, max: 100000 })}</label></div><div class="field-pair"><label>Saw kerf <small>${getUnits()}</small>${lengthInput('kerf', s.kerf, { min: 0, max: 100 })}</label><label>Edge trim <small>${getUnits()}</small>${lengthInput('margin', s.margin, { min: 0, max: 1000 })}</label></div><label>Offcut priority<select name="strategy">${[
   ['optimal', 'Best yield'],
   ['square', 'Square offcuts'],
   ['long', 'Long offcuts'],
 ]
   .map(([v, l]) => `<option value="${v}" ${s.strategy === v ? 'selected' : ''}>${l}</option>`)
   .join(
     '',
   )}</select></label><label class="checkrow"><input name="useStock" type="checkbox" ${s.useStock ? 'checked' : ''}>Limit to my stock</label><label class="checkrow"><input name="reuseOffcuts" type="checkbox" ${s.reuseOffcuts !== false ? 'checked' : ''}>Use saved offcuts before new sheets</label><button class="update">${icon('check', 15)}Apply settings</button></form></section></div>
 ${materialSupply(plan)}
 <section class="panel part-panel"><header class="panel-head"><div><span class="panel-icon">${icon('list', 17)}</span><h2>Parts list</h2><span class="count">${rows.length}</span></div><div><button class="quiet" id="turn-parts">↻ Rotation</button><button class="quiet" id="csv">${icon('download', 15)}CSV</button></div></header><div class="scroll"><table><thead><tr><th>Part</th><th>Material</th><th>Length × width (${getUnits()})</th><th>Qty</th><th>Rotation</th><th>Edges</th><th></th></tr></thead><tbody>${rows.map((r, i) => `<tr data-id="${esc(r.id)}" class="${r.id === selected ? 'selected' : ''}"><td><span class="swatch" style="background:${colors[i % colors.length]}"></span><small class="code">${partCode(rows, r.id)}</small> ${esc(r.name)}</td><td>${esc(r.material)}</td><td>${formatLength(r.width)} × ${formatLength(r.height)}</td><td>${r.qty}</td><td>${r.rotate ? 'Allowed' : 'Locked'}</td><td>${(r.edges || []).filter(Boolean).length}/4</td><td><button class="icon-btn" data-edit aria-label="Edit ${esc(r.name)}">${icon('edit', 15)}</button><button class="icon-btn" data-remove aria-label="Remove ${esc(r.name)}">${icon('trash', 15)}</button></td></tr>`).join('') || '<tr><td colspan="7">Add your first part to start a cutting plan.</td></tr>'}</tbody></table></div></section>`;
    el.querySelector('#sheet').onchange = (e) => {
      idx = +e.target.value;
      render();
    };
    el.querySelector('#turn-parts').onclick = () =>
      formDialog(
        'Part rotation',
        '<label>Rotation for all parts<select name="mode"><option value="off">Lock grain orientation</option><option value="on">Allow 90° rotation</option></select></label>',
        (f) => {
          for (const r of p.parts) editCutRow(r, { rotate: f.get('mode') === 'on' });
          ctx.save();
          render();
        },
        'Apply to all parts',
      );
    el.querySelector('#drilling-cards').onclick = () => ctx.printDrillingCards();
    el.querySelector('#shop-packet').onclick = () => ctx.printShopPacket();
    if (review.stale) el.querySelector('#update-cut-list').onclick = () => ctx.onParts(review.rows);
    for (const id of ['print', 'csv']) el.querySelector('#' + id).disabled = review.stale;
    el.querySelector('#print').onclick = () => printPlan(ctx);
    el.querySelector('#add').onclick = () => editPart(ctx);
    el.querySelector('#enlarge').onclick = () => {
      const d = document.createElement('dialog');
      d.className = 'big-map';
      d.innerHTML =
        '<header><h2>' +
        (sh ? blankLabel(sh, idx) : 'Cutting layout') +
        '</h2><button>Close</button></header>' +
        drawSheet(sh, rows, selected, p.keptOffcuts, idx + 10000);
      document.body.append(d);
      d.querySelector('button').onclick = () => d.close();
      d.onclose = () => d.remove();
      d.showModal();
    };
    el.querySelector('#setup').onsubmit = (e) => {
      e.preventDefault();
      const f = lengthFormData(e.target);
      if (!f) return;
      const old = s.material,
        mat = f.get('material').trim();
      if (!mat) return;
      for (const key of ['width', 'height', 'kerf', 'margin']) s[key] = Number(f.get(key));
      s.material = mat;
      s.strategy = f.get('strategy');
      s.useStock = f.has('useStock');
      s.reuseOffcuts = f.has('reuseOffcuts');
      if (old !== mat) for (const r of rows) if (r.material === old) editCutRow(r, { material: mat });
      ctx.save();
      render();
      ctx.notify('Sheet settings applied');
    };
    const pick = (e) => {
      const t = e.target.closest('[data-pick],[data-off]');
      if (!t) return;
      if (t.hasAttribute('data-off')) {
        const k = offcutKey(sh, sh.offcuts[+t.dataset.off], idx);
        p.keptOffcuts ??= [];
        p.keptOffcuts = p.keptOffcuts.includes(k)
          ? p.keptOffcuts.filter((v) => v !== k)
          : [...p.keptOffcuts, k];
        ctx.save();
      } else selected = t.dataset.pick;
      render();
    };
    el.querySelector('#drawing').onclick = pick;
    el.querySelector('#drawing').onkeydown = (e) => {
      if ([' ', 'Enter'].includes(e.key)) {
        e.preventDefault();
        pick(e);
      }
    };
    el.querySelector('.part-panel tbody').onclick = (e) => {
      const tr = e.target.closest('tr[data-id]');
      if (!tr) return;
      const r = rows.find((v) => v.id === tr.dataset.id);
      if (e.target.closest('[data-edit]')) editPart(ctx, r);
      else if (e.target.closest('[data-remove]'))
        formDialog(
          'Remove part',
          `<p>Remove ${esc(r.name)} and its ${r.qty} planned piece(s)?</p>`,
          () => {
            p.parts = rows.filter((v) => v.id !== r.id);
            ctx.save();
            render();
          },
          'Remove',
        );
      else {
        selected = r.id;
        const sheetIndex = plan.sheets.findIndex((s) => s.placements.some((v) => v.id === r.id));
        if (sheetIndex >= 0) idx = sheetIndex;
        render();
      }
    };
    el.querySelector('#csv').onclick = () => {
      const quote = (v) =>
        '"' +
        String(v ?? '')
          .replace(/^\s*[=+@-]/, "'$&")
          .replaceAll('"', '""') +
        '"';
      download(
        'parts.csv',
        [
          [
            'Part',
            'Material',
            'Length mm',
            'Width mm',
            'Qty',
            'Rotate',
            'Top',
            'Right',
            'Bottom',
            'Left',
            ...(getUnits() === 'in' ? ['Length (in)', 'Width (in)'] : []),
            'Top band', 'Right band', 'Bottom band', 'Left band', 'Shop note',
          ],
          ...rows.map((r) => [
            r.name,
            r.material,
            r.width,
            r.height,
            r.qty,
            r.rotate,
            ...Array.from({ length: 4 }, (_, i) => !!r.edges?.[i]),
            ...(getUnits() === 'in' ? [formatLength(r.width), formatLength(r.height)] : []),
            ...Array.from({ length: 4 }, (_, i) => (r.edges?.[i] ? r.edgeBands?.[i] || r.band || '' : '')),
            r.note,
          ]),
        ]
          .map((line) => line.map(quote).join(','))
          .join('\r\n'),
        'text/csv',
      );
    };
  };
  render();
  return {
    refreshUnits() {
      const draft = lengthFormData(el.querySelector('#setup'));
      if (!draft) return false;
      render();
      const form = el.querySelector('#setup');
      for (const input of form.querySelectorAll('input[data-length]')) {
        const mm = Number(draft.get(input.name));
        input.dataset.mm = String(mm);
        input.defaultValue = input.value = formatLength(mm);
      }
      form.elements.material.value = draft.get('material');
      form.elements.strategy.value = draft.get('strategy');
      form.elements.useStock.checked = draft.has('useStock');
      form.elements.reuseOffcuts.checked = draft.has('reuseOffcuts');
    },
  };
}
