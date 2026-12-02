import { cleanMm } from '../measurement.js';
import { footprint, makeModule } from './model.js';

// Alignment uses room axes, including the swapped width and depth of a rotated item.
export const alignModes = {
  left: ['Left edges (X)', 'x', 'width', 0],
  right: ['Right edges (X)', 'x', 'width', 1],
  centerX: ['Centers across the room (X)', 'x', 'width', 0.5],
  back: ['Back edges (Z)', 'z', 'depth', 0],
  front: ['Front edges (Z)', 'z', 'depth', 1],
  centerZ: ['Centers along room depth (Z)', 'z', 'depth', 0.5],
};

export function alignmentChanges(modules, referenceId, targetIds, mode) {
  const lookup = new Map(modules.map((m) => [m.id, m]));
  if (!lookup.has(referenceId) || !Object.hasOwn(alignModes, mode))
    throw Error('Select a reference item and alignment.');
  const targets = [...new Set(targetIds)].filter((id) => id !== referenceId);
  if (!targets.length) throw Error('Select at least one item to move apart from the reference.');
  if (targets.some((id) => !lookup.has(id))) throw Error('A selected item is unavailable.');
  const [, axis, size, fraction] = alignModes[mode];
  const reference = footprint(makeModule(lookup.get(referenceId).type, lookup.get(referenceId)));
  return targets.map((id) => {
    const m = lookup.get(id);
    const f = footprint(makeModule(m.type, m));
    const value = Number(reference[axis]) + (reference[size] - f[size]) * fraction;
    return { id, x: Number(f.x), z: Number(f.z), [axis]: cleanMm(value) };
  });
}
