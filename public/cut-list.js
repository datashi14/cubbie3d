import { toCutParts } from './designer/model.js';

const cutFields = [
  'moduleId', 'moduleIds', 'name', 'width', 'height', 'qty', 'thickness',
  'material', 'rotate', 'edges', 'band', 'paint',
];

export function editCutRow(row, changes) {
  if (row.moduleId) {
    const overrides = { ...row.plannerOverrides };
    if (changes.rotate !== undefined) overrides.rotate = changes.rotate;
    if (changes.edges !== undefined) overrides.edges = changes.edges;
    if (changes.material !== undefined) overrides.material = changes.material;
    if (Object.keys(overrides).length) row.plannerOverrides = overrides;
  }
  Object.assign(row, changes);
}

function signature(row) {
  return JSON.stringify(
    cutFields.map((key) => (key === 'paint' && row.paint ? [row.paint.ral, row.paint.sheen] : row[key])),
  );
}

export function reviewCutList(project, design) {
  const saved = project.parts ?? [];
  const remaining = new Map(toCutParts(design).map((row) => [row.id, row]));
  const linked = saved.filter((row) => row.moduleId);
  const legacyRotation = linked[0]?.rotate;
  const legacyBulkEdit = typeof legacyRotation === 'boolean' &&
    linked.every((row) => !row.plannerOverrides && row.rotate === legacyRotation) &&
    linked.some((row) => {
      const fresh = remaining.get(row.id);
      return fresh && fresh.rotate !== row.rotate && signature({ ...fresh, rotate: row.rotate }) === signature(row);
    });
  const rows = [];
  let changed = 0, removed = 0;
  for (const row of saved) {
    if (!row.moduleId) {
      rows.push(row);
      continue;
    }
    const fresh = remaining.get(row.id);
    if (!fresh) {
      removed++;
      continue;
    }
    remaining.delete(row.id);
    const overrides = row.plannerOverrides ?? (legacyBulkEdit ? { rotate: legacyRotation } : {});
    const next = {
      ...fresh,
      material: overrides.material ?? fresh.material,
      rotate: overrides.rotate ?? fresh.rotate,
      edges: overrides.edges ?? fresh.edges,
      plannerOverrides: overrides,
      ...(row.edgeBands ? { edgeBands: row.edgeBands } : {}),
      ...(row.note ? { note: row.note } : {}),
    };
    if (signature(row) !== signature(next)) changed++;
    rows.push(next);
  }
  const missing = remaining.size;
  for (const row of remaining.values()) rows.push({ ...row, plannerOverrides: {} });
  return { rows, missing, changed, removed, stale: missing + changed + removed > 0 };
}

export function cutListChanges({ missing, changed, removed }) {
  return [missing && missing + ' missing', changed && changed + ' changed', removed && removed + ' obsolete']
    .filter(Boolean).join(' · ');
}
