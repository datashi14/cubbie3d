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
async function documentWindow(page, selector, confirmation) {
  if (confirmation) await page.locator(selector).click();
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.locator(confirmation ?? selector).click()]);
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
    await page.locator('#new-project').click();
    await dialog.locator('[name=name]').fill('Shop packet pantry');
    await dialog.locator('[name=layout]').selectOption('splitPantry');
    await dialog.locator('[type=submit]').click();
    await page.locator('[data-d=Parts]').click();
    const shelf = page.locator('#ds-part option').filter({ hasText: 'Shelf 1.1' });
    await page.locator('#ds-part').selectOption(await shelf.getAttribute('value'));
    await page
      .locator('.ds-component-size')
      .getByText(/Width.*Height.*Depth/)
      .waitFor();
    await page.getByRole('heading', { name: 'Shelf under load', exact: true }).waitFor();
    const canvas = page.locator('canvas').first();
    const before = await canvas.evaluate((c) => c.toDataURL());
    await page.getByRole('button', { name: 'Side', exact: true }).click();
    assert.notEqual(await canvas.evaluate((c) => c.toDataURL()), before);
    await page.locator('[data-d=sag]').click();
    await page.locator('[data-d=Cabinet]').click();
    await page.getByText('Doors and drawers', { exact: true }).click();
    await page.getByRole('checkbox', { name: 'Leave doors off for now' }).uncheck();
    await page.locator('[name=handle]').selectOption('knob');
    await page.getByRole('button', { name: 'Apply changes', exact: true }).click();
    await page.locator('[data-nav=planner]').click();
    const shop = await documentWindow(page, '#shop-packet', 'dialog[open] button[type=submit]');
    assert.ok(shop.pages > 3);
    await shop.popup.getByRole('heading', { name: 'Mark, drill and glue' }).waitFor();
    await shop.popup.getByText('Dry-fit and assemble', { exact: true }).waitFor();
    assert.ok((await shop.popup.locator('.glue-zone').count()) >= 4);
    assert.ok((await shop.popup.getByText('Handle fixing', { exact: true }).count()) >= 1);
    assert.match(await shop.popup.locator('article').nth(1).innerText(), /Cut sheet|Cut offcut/);
    await shop.popup.close();
    assert.deepEqual(failures, []);
    console.log(
      'PASS ' +
        drill.pages +
        '-page drilling PDF, joined stone PDF with both cutout datums, router SVG/DXF, elevation SVG/PNG and 2800 × 2100 branded presentation PNG, selected dimensions, shelf load view and combined shop packet',
    );
  } finally {
    await context.close();
  }
}

export async function verifyCutReview(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 960 } });
  page.setDefaultTimeout(8000);
  const dialog = page.locator('dialog[open]');
  const submit = () => dialog.locator('button[type=submit]').click();
  const nav = (view) => page.locator('[data-nav=' + view + ']').click();
  const row = (name) => page.locator('.part-panel tbody tr').filter({ hasText: name });
  try {
    await page.goto(url + '/#planner');
    await page.locator('#turn-parts').click();
    await dialog.locator('[name=mode]').selectOption('off');
    await submit();
    await page.evaluate(() => { window.print = () => {}; });
    await page.locator('#print').click();
    const [packet] = await Promise.all([page.waitForEvent('popup'), page.locator('#shop-packet').click()]);
    await packet.getByRole('heading', { name: 'Parts to cut', exact: true }).waitFor();
    assert.ok(await page.locator('#print-area .sheet-drawing').count());
    assert.equal(await packet.locator('.sheet-drawing').count(), await page.locator('#print-area .sheet-drawing').count());
    const placements = (locator) => locator.evaluateAll((parts) => parts.map((part) => [
      part.dataset.pick,
      ...['x', 'y', 'width', 'height'].map((key) => part.querySelector(':scope > rect').getAttribute(key)),
    ]));
    assert.deepEqual(await placements(packet.locator('.map-piece')), await placements(page.locator('#print-area .map-piece')));
    await packet.close();

    await page.locator('#new-project').click();
    await dialog.locator('[name=name]').fill('Cut review base');
    await dialog.locator('[name=layout]').selectOption('base');
    await submit();
    await page.locator('#ds-props [name=width]').fill('750');
    await page.locator('[data-d=send]').click();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(await page.locator('#ds-props [name=width]').inputValue(), '750');
    await page.locator('[data-d=send]').click();
    await submit();
    await row('Shelf 1.1').getByText(/714 ×/).waitFor();
    await row('Shelf 1.1').getByRole('button', { name: /Edit/ }).click();
    await dialog.locator('[name=band0]').fill('Oak tape');
    await dialog.locator('[name=note]').fill('Show face up');
    await submit();
    await page.locator('#add').click();
    await dialog.locator('[name=name]').fill('Test jig');
    await submit();
    await page.getByRole('heading', { name: 'Material required' }).waitFor();
    await row('Test jig').locator('td').first().click();
    assert.match(await row('Test jig').getAttribute('class'), /selected/);
    await row('Test jig').getByRole('button', { name: 'Edit Test jig' }).click();
    await dialog.locator('[name=qty]').fill('2');
    await submit();
    assert.equal(await row('Test jig').locator('td').nth(3).innerText(), '2');
    await nav('designer');
    await page.locator('#ds-props [name=width]').fill('800');
    await page.locator('#ds-props button[type=submit]').click();
    await nav('planner');
    await page.getByRole('alert').filter({ hasText: '8 changed' }).waitFor();
    assert.equal(await page.locator('#print').isDisabled(), true);
    assert.equal(await page.locator('#csv').isDisabled(), true);
    await page.locator('#update-cut-list').click();
    await row('Shelf 1.1').getByText(/764 ×/).waitFor();
    assert.equal(await row('Test jig').locator('td').nth(3).innerText(), '2');
    const csv = await download(page, '#csv');
    assert.match(csv.bytes.toString(), /Shelf 1\.1[^\n]*"764"[^\n]*"Oak tape"[^\n]*"Show face up"/);
    const [updated] = await Promise.all([page.waitForEvent('popup'), page.locator('#shop-packet').click()]);
    await updated.getByText('Show face up', { exact: true }).waitFor();
    assert.match(await updated.getByText('Show face up', { exact: true }).locator('..').innerText(), /764.*Oak tape/);
    await updated.close();
    await row('Test jig').getByRole('button', { name: 'Remove Test jig' }).click();
    await submit();
    await row('Test jig').waitFor({ state: 'detached' });
    console.log('PASS matching print layouts, pending size confirmation, stale cut list refresh and placed part controls');
  } finally {
    await page.close();
  }
}
