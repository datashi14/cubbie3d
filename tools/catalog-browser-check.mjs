// Verify catalog insertion and template reuse through the normal local designer.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { defaultRoom } from '../public/designer/model.js';
import { defaultSettings } from '../public/optimizer.js';

export async function verifyCatalog(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const key = 'cubbie3d.workspace.v1';
    const state = {
      version: 1,
      activeId: 'first',
      stock: [],
      projects: ['first', 'second'].map((id) => ({
        id,
        name: id,
        parts: [],
        modules: [],
        room: defaultRoom(),
        settings: defaultSettings,
      })),
    };
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(
      ({ key, state }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
      },
      { key, state },
    );
    const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    const action = (id) =>
      page
        .locator('[data-d="' + id + '"]')
        .first()
        .click();
    const tile = (id) =>
      page
        .locator('[data-catalog-item="' + id + '"]')
        .first()
        .click();
    const group = (id) => page.locator('[data-catalog-group="' + id + '"]').click();
    const dialog = page.locator('dialog[open]');
    await page.goto(url + '/#designer');
    await page.locator('.ds-featured-items img').first().waitFor();
    assert.equal(await page.locator('.ds-featured-items img').count(), 6);
    const tiles = page.locator('.ds-featured-items img');
    await tiles.evaluateAll(async (images) => Promise.all(images.map((img) => img.decode())));
    assert.equal(await tiles.evaluateAll((images) => new Set(images.map((img) => img.src)).size), 6);
    if (process.env.CUBBIE_QA_IMAGES)
      await page.screenshot({ path: join(process.env.CUBBIE_QA_IMAGES, 'designer-catalog.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await tiles.evaluateAll((images) =>
        images.every((img) => img.closest('button').getBoundingClientRect().right <= innerWidth),
      ),
    );
    await page.setViewportSize({ width: 1440, height: 960 });
    await tile('assembly:lKitchen');
    const kitchen = (await read()).projects[0].modules;
    assert.ok(kitchen.some((m) => m.type === 'openUpper') && kitchen.some((m) => m.angle === 270));
    await action('undo');
    assert.equal((await read()).projects[0].modules.length, 0);
    await action('Catalog');
    const search = page.getByRole('searchbox', { name: 'Search all designs' });
    await search.fill('chair');
    assert.ok(await page.locator('[data-catalog-item="diningChair"]').isVisible());
    await search.fill('no-matching-design');
    await page.getByText('No designs match this search.').waitFor();
    await group('Furniture');
    const units = page.locator('#measure-units');
    await units.selectOption('in');
    assert.equal(await page.locator('[data-catalog-group="Furniture"]').getAttribute('aria-pressed'), 'true');
    await units.selectOption('mm');
    await tile('diningChair');
    const seat = page.locator('#ds-props [name=seatHeight]');
    await seat.fill('3/');
    await units.selectOption('in');
    assert.equal(await units.inputValue(), 'mm');
    await seat.fill('465');
    await units.selectOption('in');
    assert.ok(Math.abs(Number(await seat.inputValue()) * 25.4 - 465) < 0.001);
    await units.selectOption('mm');
    assert.equal(await seat.inputValue(), '465');
    await page.locator('#ds-props [type=submit]').click();
    assert.equal((await read()).projects[0].modules[0].seatHeight, 465);
    await action('preset');
    await dialog.locator('[name=label]').fill('Shop chair');
    await dialog.locator('[type=submit]').click();
    await action('Catalog');
    await group('My designs');
    await page.getByRole('button', { name: 'Add Shop chair', exact: true }).click();
    await action('saveArrangement');
    await dialog.locator('[name=label]').fill('Pair of chairs');
    await dialog.locator('[type=submit]').click();
    const saved = await read();
    assert.equal(saved.assemblyPresets[0].modules.length, 2);
    await page.reload();
    await action('Catalog');
    await group('My designs');
    await page.getByRole('button', { name: 'Add Pair of chairs', exact: true }).click();
    const items = (await read()).projects[0].modules;
    assert.equal(items.length, 4);
    assert.equal(new Set(items.map((m) => m.id)).size, 4);
    assert.ok(items.every((m) => m.seatHeight === 465));
    await page.locator('[data-module]').nth(2).click();
    await action('Parts');
    const face = page.locator('#ds-part');
    await face.selectOption({ index: 2 });
    const faceId = await face.inputValue();
    const drawing = page.locator('.ds-stage canvas');
    await drawing.scrollIntoViewIfNeeded();
    const bounds = await drawing.boundingBox();
    const initialFrame = await drawing.evaluate((canvas) => canvas.toDataURL());
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 + 80, bounds.y + bounds.height / 2 + 22, { steps: 3 });
    await page.mouse.up();
    const camera = await drawing.evaluate((canvas) => canvas.toDataURL());
    assert.ok(camera !== initialFrame);
    await units.selectOption('in');
    assert.equal(await face.inputValue(), faceId);
    assert.match(await page.locator('.ds-component-size').innerText(), /Width .* in/);
    assert.notEqual(await drawing.evaluate((canvas) => canvas.toDataURL()), camera);
    await units.selectOption('mm');
    assert.equal(await drawing.evaluate((canvas) => canvas.toDataURL()), camera);
    await action('alignItems');
    await dialog.locator('[name=reference]').selectOption(items[0].id);
    await dialog.locator('[name=alignMode]').selectOption('right');
    await dialog.locator('[name=move-1]').focus();
    await page.keyboard.press('Space');
    await dialog.locator('[name=move-2]').check();
    await dialog.locator('[type=submit]').click();
    const aligned = (await read()).projects[0].modules;
    assert.deepEqual(
      aligned.map((m) => m.x),
      [items[0].x, items[0].x, items[0].x, items[3].x],
    );
    await action('undo');
    assert.deepEqual((await read()).projects[0].modules, items);
    await action('send');
    const rows = (await read()).projects[0].parts;
    assert.equal(rows.length, 60);
    assert.ok(rows.some((p) => p.name.endsWith(' / Backrest')));
    // Open the second project in a fresh tab using the same personal workspace.
    await page.evaluate((k) => {
      const s = JSON.parse(localStorage.getItem(k));
      s.activeId = 'second';
      localStorage.setItem(k, JSON.stringify(s));
    }, key);
    await page.goto(url + '/#designer');
    await page.reload();
    await action('Catalog');
    await group('My designs');
    await page.getByRole('button', { name: 'Add Pair of chairs', exact: true }).click();
    assert.equal((await read()).projects[1].modules.length, 2);
    assert.deepEqual(errors, []);
    console.log(
      'PASS catalog and personal templates, keyboard multi-item alignment and undo, unit changes with draft, tab, part and camera preservation',
    );
  } finally {
    await context.close();
  }
}
