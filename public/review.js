import { buildProject, toCutParts } from './designer/model.js';
import { esc, icon } from './ui.js';

const cutFields = [
  'moduleId',
  'moduleIds',
  'name',
  'width',
  'height',
  'qty',
  'thickness',
  'material',
  'rotate',
  'edges',
  'band',
  'paint',
];
function cutSignature(r) {
  return JSON.stringify(
    cutFields.map((k) => (k === 'paint' && r.paint ? [r.paint.ral, r.paint.sheen] : r[k])),
  );
}
export function reviewProject(project, plan) {
  const design = buildProject(project),
    generated = toCutParts(design);
  const byId = new Map(project.parts.filter((p) => p.moduleId).map((p) => [p.id, cutSignature(p)]));
  let missing = 0,
    changed = 0;
  for (const row of generated) {
    if (!byId.has(row.id)) missing++;
    else if (byId.get(row.id) !== cutSignature(row)) changed++;
    byId.delete(row.id);
  }
  const unplaced = new Map();
  for (const row of plan.unplaced) {
    const group = unplaced.get(row.id) || { name: row.name, qty: 0 };
    group.qty++;
    unplaced.set(row.id, group);
  }
  return {
    generated,
    warnings: design.warnings,
    missing,
    changed,
    removed: byId.size,
    unplaced: [...unplaced.values()],
    invalid: plan.invalid,
  };
}
export function mountReview(el, ctx) {
  const p = ctx.project,
    plan = ctx.getPlan(),
    r = reviewProject(p, plan);
  const stale = r.changed + r.missing + r.removed;
  const task = (label, action = 'planner') =>
    '<button type="button" data-review="' + action + '">' + label + '</button>';
  const row = (text, action = '') => '<li><span>' + esc(text) + '</span>' + action + '</li>';
  const section = (title, summary, items, action = '') =>
    '<section class="panel review-section"><header><h2>' +
    title +
    '</h2>' +
    action +
    '</header><p>' +
    esc(summary) +
    '</p>' +
    (items ? '<ul>' + items + '</ul>' : '') +
    '</section>';
  const status =
    !p.parts.length && !p.modules.length
      ? 'Start your project'
      : stale || r.warnings.length || r.invalid.length || r.unplaced.length
        ? 'Items to review'
        : 'Checks complete';
  el.innerHTML =
    '<div class="page-title"><div><div class="project-tag">' +
    icon('folder', 15) +
    esc(p.name) +
    '</div><h1>Before cutting</h1><p>' +
    status +
    ' · ' +
    p.modules.length +
    ' design items · ' +
    plan.placed +
    ' pieces placed · ' +
    plan.fullSheets +
    ' full sheets · ' +
    plan.offcutsUsed +
    ' offcuts</p></div><div class="actions">' +
    task('Shop packet', 'shopPacket') +
    '</div></div><div class="review-grid">' +
    section(
      'Drawing and cut list',
      stale
        ? [
            r.missing && r.missing + ' missing',
            r.changed && r.changed + ' changed',
            r.removed && r.removed + ' obsolete',
          ]
            .filter(Boolean)
            .join(' · ') + ' design rows. Updating preserves manually added parts.'
        : r.generated.length
          ? 'The cut list matches the current drawing.'
          : p.parts.length
            ? 'This project contains manual cut-list parts.'
            : 'Choose a design or add your first cut-list part.',
      '',
      stale ? task('Update cut list', 'update') : task('Open designer', 'designer'),
    ) +
    section(
      'Fit and construction',
      r.warnings.length
        ? r.warnings.length + ' design checks need attention.'
        : p.modules.length
          ? 'No fit warnings from the modeled geometry.'
          : 'Add a design to check fit.',
      r.warnings
        .map((w) =>
          row(w.text, w.moduleId ? '<button data-focus="' + esc(w.moduleId) + '">Inspect</button>' : ''),
        )
        .join(''),
    ) +
    section(
      'Sheet layout',
      r.unplaced.length || r.invalid.length
        ? 'Review part sizes, grain direction and available sheets.'
        : p.parts.length
          ? 'Every current cut-list piece fits on a sheet.'
          : 'Add pieces to plan your sheets.',
      r.invalid.map((v) => row(v.name + ' · ' + v.reason)).join('') +
        r.unplaced.map((v) => row(v.name + ' · ' + v.qty + ' unplaced')).join(''),
      task('Open cut planner'),
    ) +
    '</div>';
  el.onclick = (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.dataset.focus) ctx.focusModule(b.dataset.focus);
    else if (b.dataset.review === 'shopPacket') ctx.printShopPacket();
    else if (b.dataset.review === 'update') ctx.onParts(r.generated);
    else if (b.dataset.review) ctx.navigate(b.dataset.review);
  };
}
