import { esc } from './documents.js';
import { lengthWithUnit } from '../units.js';

export function shelfColor(value, reference) {
  const t = Math.min(1, value / Math.max(reference, 0.1));
  const start = [133, 175, 152],
    finish = [184, 73, 43];
  return 'rgb(' + start.map((value, i) => Math.round(value + (finish[i] - value) * t)).join(',') + ')';
}
export function shelfPreview(panel) {
  const grid = panel.deflection?.grid;
  if (!grid?.length) return '';
  const columns = grid[0].length,
    rows = grid.length;
  const profile = grid[0].map((_, col) => Math.max(...grid.map((row) => row[col])));
  const peak = Math.max(...profile, 0.01);
  const reactions = panel.deflection.reactions ?? [];
  const highestReaction = Math.max(1, ...reactions.map((s) => Math.abs(s.force)));
  const supportMarks = reactions
    .map(
      ({ column, row, force }) =>
        '<circle cx="' +
        (27 + column * 30) +
        '" cy="' +
        (16 + row * 16) +
        '" r="' +
        (2 + 4 * Math.sqrt(Math.abs(force) / highestReaction)) +
        '" fill="#264b64" stroke="white"><title>' +
        (force >= 0 ? 'Supporting reaction ' : 'Hold-down reaction ') +
        Math.abs(force).toFixed(1) +
        ' N</title></circle>',
    )
    .join('');

  return (
    '<section class="ds-shelf-preview"><h3>Shelf under load</h3><p>Estimated maximum sag ' +
    lengthWithUnit(panel.sag) +
    ' · reference ' +
    lengthWithUnit(panel.width / 200) +
    '</p>' +
    '<h4>Top · deflection map</h4><svg viewBox="0 0 234 104" role="img" aria-label="Shelf deflection map, back edge at top">' +
    grid
      .map((row, y) =>
        row
          .map(
            (value, x) =>
              '<rect x="' +
              (x * 30 + 12) +
              '" y="' +
              (y * 16 + 8) +
              '" width="30" height="16" fill="' +
              shelfColor(value, panel.width / 200) +
              '"><title>' +
              esc(lengthWithUnit(value)) +
              '</title></rect>',
          )
          .join(''),
      )
      .join('') +
    supportMarks +
    '<text x="12" y="101" font-size="10">Front edge</text></svg>' +
    '<h4>Side · sag across the span</h4><svg viewBox="0 0 234 72" role="img" aria-label="Shelf sag profile with deflection exaggerated">' +
    '<path d="M12 12h210" stroke="#788a7f" stroke-dasharray="4 3"/><polyline fill="none" stroke="#924323" stroke-width="2" points="' +
    profile.map((mm, i) => 12 + (i * 210) / (columns - 1) + ',' + (12 + (mm / peak) * 43)).join(' ') +
    '"/>' +
    '<text x="12" y="70" font-size="10">Span ' +
    esc(lengthWithUnit(panel.width)) +
    '</text></svg>' +
    '<p>Warm areas bend more. Blue marks show where the modeled supports take load. The side profile is exaggerated.</p></section>'
  );
}
