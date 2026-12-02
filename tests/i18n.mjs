import test from 'node:test';
import assert from 'node:assert/strict';
import { rows } from '../public/locales/messages.js';
import { locales, translate, setLocale } from '../public/i18n.js';

test('every interface key has exactly one translation for each supported language', () => {
  assert.deepEqual(Object.keys(locales), ['en', 'de', 'es', 'pl', 'pt', 'ru']);
  assert.equal(new Set(rows.map((row) => row[0])).size, rows.length);
  for (const row of rows) {
    assert.equal(row.length, 6, row[0]);
    assert.ok(
      row.every((cell) => cell && cell.trim() === cell),
      row[0],
    );
    for (const [i, lang] of Object.keys(locales).entries())
      assert.equal(translate(row[0], lang), row[i], row[0] + ' ' + lang);
  }
});
test('translation preserves numeric identifiers, units and unknown text', () => {
  assert.equal(translate('Sheet 03', 'pl'), 'Płyta 03');
  assert.equal(translate('  8 of 10 pieces placed  ', 'es'), '  8 de 10 piezas colocadas  ');
  assert.equal(translate('Length (mm)', 'de'), 'Länge (mm)');
  assert.equal(translate('Board thickness · mm', 'ru'), 'Толщина плиты · mm');
  assert.equal(translate('47.5 m of edge banding', 'pt'), '47.5 m de orla');
  assert.equal(translate('Open Cut planner', 'de'), 'Öffnen: Zuschnittplanung');
  assert.equal(translate('Alex’s shelf', 'de'), 'Alex’s shelf');
  setLocale('ru');
  assert.equal(translate('Projects'), 'Проекты');
  setLocale('en');
  assert.equal(translate('Projects'), 'Projects');
  assert.equal(setLocale('invalid'), 'en');
});

test('local design navigation, materials, catalog and cut review use each supported language', () => {
  for (const locale of Object.keys(locales).filter((lang) => lang !== 'en')) {
    for (const label of [
      'Before cutting',
      'Material library',
      'Browse catalog',
      'My designs',
      'Starting layout',
      'Save arrangement',
      'Update cut list',
      'Use in cut planner',
      'Find material',
      'Download offer',
    ]) {
      assert.notEqual(translate(label, locale), label);
    }
    assert.ok(translate('Actual thickness (in)', locale).endsWith(' (in)'));
    assert.ok(translate('Price per blank (USD)', locale).endsWith(' (USD)'));
  }
  assert.equal(translate('Add Dining chair', 'de'), 'Esszimmerstuhl hinzufügen');
});
