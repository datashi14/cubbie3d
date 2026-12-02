import { cleanMm } from '../measurement.js';
import { getUnits } from '../units.js';
import { footprint } from './model.js';

export function attachFloorPlan(dialog, modules, room) {
  const svg = dialog.querySelector('[data-floor-plan]');
  const items = new Map(modules.map((m) => [m.id, m]));
  const moves = new Map();
  let drag;

  function position(item, x, z) {
    const m = items.get(item.getAttribute('data-floor-item'));
    const box = footprint(m);
    const clamp = (value, size, bound) => cleanMm(Math.min(Math.max(0, bound - size), Math.max(0, value)));
    const value = { x: clamp(x, box.width, room.width), z: clamp(z, box.depth, room.depth) };
    item.setAttribute('transform', 'translate(' + value.x + ' ' + value.z + ')');
    if (value.x === m.x && value.z === m.z) moves.delete(m.id);
    else moves.set(m.id, value);
  }
  const coords = (event) =>
    new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  svg.addEventListener('pointerdown', (event) => {
    const item = event.target.closest('[data-floor-item]');
    if (!item || event.button !== 0) return;
    const m = items.get(item.getAttribute('data-floor-item'));
    item.focus();
    const start = moves.get(m.id) ?? m;
    drag = { item, start, point: coords(event), id: event.pointerId };
    svg.setPointerCapture(event.pointerId);
  });
  svg.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const point = coords(event);
    const increment = getUnits() === 'in' ? 25.4 / 4 : 5;
    const snap = (n) => Math.round(n / increment) * increment;
    position(
      drag.item,
      snap(drag.start.x + point.x - drag.point.x),
      snap(drag.start.z + point.y - drag.point.y),
    );
  });
  for (const type of ['pointerup', 'pointercancel'])
    svg.addEventListener(type, () => {
      drag = undefined;
    });
  dialog.addEventListener('keydown', (event) => {
    const item = event.target.closest('[data-floor-item]');
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    if (!item || !direction) return;
    event.preventDefault();
    const m = items.get(item.getAttribute('data-floor-item')),
      start = moves.get(m.id) ?? m;
    const increment = (getUnits() === 'in' ? 25.4 : 25) * (event.shiftKey ? 4 : 1);
    position(item, start.x + direction[0] * increment, start.z + direction[1] * increment);
  });
  return moves;
}
