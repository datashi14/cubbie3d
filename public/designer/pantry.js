export const pantryLayouts = {
  split: 'Upper shelves + lower pull-outs',
  open: 'Open upper bay + lower pull-outs',
  drawers: 'Full-height pull-outs',
};

export function isStoragePantry(type) {
  return ['larderStorage', 'splitPantry', 'trayPantry'].includes(type);
}
