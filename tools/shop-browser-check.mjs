// Part of the optional Playwright suite. Exercise printable documents and
// downloads through the design workspace with an isolated two-cabinet job.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { defaultRoom, makeModule } from '../public/designer/model.js';
import { defaultSettings } from '../public/optimizer.js';

function pngDimensions(buffer) {
  assert.equal(buffer.subarray(1, 4).toString(), 'PNG');
  assert.equal(buffer.subarray(12, 16).toString(), 'IHDR');
  return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
}
async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  assert.equal(await file.failure(), null);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}
async function documentWindow(page, selector) {
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.locator(selector).click()]);
  await popup.locator('article').first().waitFor();
  assert.equal(await popup.getByRole('button', { name: 'Print / Save PDF' }).count(), 1);
  const rendered = await popup.pdf({ preferCSSPageSize: true, printBackground: true });
  assert.equal(rendered.subarray(0, 5).toString(), '%PDF-');
  const pages = [...rendered.toString('latin1').matchAll(/\/Type\s*\/Page\b/g)].length;
  return { popup, pages };
}
export async function verifyShopOutputs(browser, url) {
  const project = {
    id: 'shop-fixture',
    name: 'Test kitchen',
    parts: [],
    settings: defaultSettings,
    room: defaultRoom(),
    modules: [
      makeModule('sink', {
        id: 'sink',
        width: 600,
        worktop: 'stone',
        handle: 'gola',
        cutout: { x: 50, z: 75, width: 400, depth: 360 },
      }),
      makeModule('base', {
        id: 'hob',
        x: 600,
        worktop: 'stone',
        appliance: 'Hob',
        cutout: { x: 101, z: 86, width: 390, depth: 430 },
      }),
    ],
  };
  const state = {
    version: 1,
    activeId: project.id,
    projects: [project],
    stock: [],
    terms: { name: 'QA Joinery', address: 'Workshop 1' },
  };
  const context = await browser.newContext({ viewport: { width: 1400, height: 960 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const failures = [];
    context.on('weberror', (v) => failures.push(v.error().message));
    await page.addInitScript((s) => {
      if (!localStorage.length) localStorage.setItem('cubbie3d.workspace.v1', JSON.stringify(s));
    }, state);
    await page.goto(url + '/#designer');
    await page.locator('[data-d=roomEdit]').click();
    const dialog = page.locator('dialog[open]');
    await dialog.locator('[name=continuousRuns]').check();
    await dialog.locator('[name=stoneBlank]').fill('2400');
    await dialog.locator('[type=submit]').click();
    await page.locator('[data-d=photoExport]').click();
    await dialog.locator('[name=format]').selectOption('Landscape 4:3');
    await dialog.locator('[name=brand]').check();
    const photo = await download(page, 'dialog[open] [type=submit]');
    assert.deepEqual(pngDimensions(photo.bytes), [2800, 2100]);
    await page.locator('[data-d=Documents]').click();
    const drill = await documentWindow(page, '[data-d=drill]');
    assert.ok(drill.pages > 5);
    assert.ok((await drill.popup.locator('article table tr').count()) > 20);
    await drill.popup.close();
    const stone = await documentWindow(page, '[data-d=stone]');
    assert.equal(stone.pages, 1);
    const text = await stone.popup.locator('article').innerText();
    assert.match(text, /1200 × 580 × 30 mm/);
    assert.match(text, /Cutout X 50 \/ Z 75/);
    assert.match(text, /Cutout X 701 \/ Z 86/);
    assert.equal(await stone.popup.locator('article svg rect[fill="none"]').count(), 2);
    await stone.popup.close();
    const template = await download(page, '[data-d=svg]'),
      dxf = await download(page, '[data-d=dxf]');
    assert.match(template.bytes.toString(), /width="100mm"/);
    assert.match(template.bytes.toString(), /<polygon/);
    assert.match(dxf.bytes.toString(), /AC1009/);
    assert.match(dxf.bytes.toString(), /CONTOUR/);
    assert.match(dxf.bytes.toString(), /EOF\s*$/);
    await page.locator('[name=annotation]').fill('Countertop elevation QA');
    const elev = await download(page, '[data-d=elevation]'),
      elevPng = await download(page, '[data-d=elevationpng]');
    assert.match(elev.bytes.toString(), /Countertop elevation QA/);
    const dims = pngDimensions(elevPng.bytes);
    assert.equal(Math.max(...dims), 2400);
    assert.ok(Math.min(...dims) > 500);
    assert.deepEqual(failures, []);
    console.log(
      'PASS ' +
        drill.pages +
        '-page drilling PDF, joined stone PDF with both cutout datums, router SVG/DXF, elevation SVG/PNG and 2800 × 2100 branded presentation PNG',
    );
  } finally {
    await context.close();
  }
}
