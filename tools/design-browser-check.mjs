// Exercise the personal project workflow through the same controls a woodworker uses.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function verifyDesign(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 920 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('dialog', (d) => d.accept());
    const panel = page.locator('dialog[open]');
    const nav = (id) => page.locator('#sidebar [data-nav="' + id + '"]').click();
    const action = (id) => page.locator('[data-action="' + id + '"]').click();
    const fill = (name, value) => panel.locator('[name="' + name + '"]').fill(value);
    const submit = async () => {
      await panel.locator('button[type=submit]').click();
      await panel.waitFor({ state: 'detached' });
    };
    const workspace = () => page.evaluate(() => JSON.parse(localStorage.getItem('cubbie3d.workspace.v1')));
    const project = async () => {
      const state = await workspace();
      return state.projects.find((p) => p.id === state.activeId);
    };
    const newProject = async (name, layout) => {
      await page.locator('#new-project').click();
      await fill('name', name);
      await panel.locator('[name=layout]').selectOption(layout);
      await submit();
      await page.waitForURL('**/#designer');
      assert.equal((await project()).name, name);
    };
    const addItem = async (type, name) => {
      await page.getByRole('button', { name: 'Add cabinet', exact: true }).click();
      await panel.locator('[name=type]').selectOption(type);
      await fill('name', name);
      await submit();
    };
    await page.goto(url);
    await page.locator('#sidebar [data-nav=designer]').waitFor();
    assert.equal(await page.locator('#sidebar [data-nav=account]').count(), 0);
    assert.equal(await page.getByRole('button', { name: /sign in|log in/i }).count(), 0);

    await newProject('Layout acceptance kitchen', 'assembly:lKitchen');
    const kitchen = await project();
    assert.ok(kitchen.modules.some((m) => m.angle === 270));
    assert.ok(kitchen.parts.length > kitchen.modules.length);
    await nav('review');
    await page.getByText('The cut list matches the current drawing.').waitFor();

    await newProject('Workshop bench and rack', '');
    assert.equal((await project()).modules.length, 0);
    await addItem('base', 'Bench cabinet');
    await addItem('custom', 'Odd-size rack');
    const piece = (await project()).modules.find((m) => m.name === 'Odd-size rack');
    assert.equal(piece.components.length, 1);

    await page.getByRole('button', { name: 'Add panel', exact: true }).click();
    await fill('name', 'Wide shelf');
    await fill('length', '1450');
    await fill('breadth', '350');
    await submit();
    await page.getByRole('button', { name: 'copy Wide shelf', exact: true }).click();
    let currentPiece = (await project()).modules.find((m) => m.id === piece.id);
    assert.equal(currentPiece.components.length, 3);
    assert.equal(new Set(currentPiece.components.map((c) => c.id)).size, 3);

    await nav('review');
    const warning = page
      .locator('.review-section li')
      .filter({ hasText: 'Wide shelf extends beyond the piece dimensions.' });
    assert.equal(await warning.locator('button').getAttribute('data-focus'), piece.id);
    await warning.getByRole('button', { name: 'Inspect' }).click();
    assert.equal(await page.locator('#ds-props [name=name]').inputValue(), 'Odd-size rack');
    await nav('review');
    await page.locator('[data-review=update]').click();
    await page.locator('#add').click();
    await fill('name', 'Manual jig blank');
    await submit();
    const manual = (await project()).parts.find((p) => p.name === 'Manual jig blank');
    assert.ok(manual && !manual.moduleId);

    await nav('review');
    await warning.getByRole('button', { name: 'Inspect' }).click();
    await page.getByRole('button', { name: 'edit Wide shelf', exact: true }).click();
    await fill('length', '500');
    await submit();
    await page.getByRole('button', { name: 'remove Wide shelf copy', exact: true }).click();
    await page.getByRole('button', { name: 'Add panel', exact: true }).click();
    await fill('name', 'Rear stretcher');
    await fill('length', '500');
    await fill('breadth', '80');
    await panel.locator('[name=plane]').selectOption('xy');
    await submit();

    await nav('review');
    await page.getByText(/1 missing · 1 changed · 1 obsolete/).waitFor();
    await page.locator('[data-review=update]').click();
    await page.waitForURL('**/#planner');
    const updated = await project();
    assert.deepEqual(
      updated.parts.find((p) => p.id === manual.id),
      manual,
    );
    assert.equal(updated.parts.filter((p) => p.moduleId === piece.id).length, 3);
    assert.ok(updated.parts.some((p) => p.name.endsWith(' / Rear stretcher')));
    assert.ok(!updated.parts.some((p) => p.name.endsWith(' / Wide shelf copy')));
    await nav('review');
    await page.getByText('The cut list matches the current drawing.').waitFor();

    await nav('materials');
    await page.locator('[data-material]').first().waitFor();
    assert.ok((await page.locator('[data-material]').count()) >= 12);
    await page.locator('#measure-units').selectOption('in');
    await action('duplicate');
    await fill('name', 'QA shop ply');
    await fill('thickness', '23/32');
    await fill('price', '55.25');
    await submit();
    await page.reload();
    await page.getByRole('heading', { name: 'QA shop ply' }).waitFor();
    await action('edit');
    await fill('finish', 'Stone blue');
    await submit();
    await action('stock');
    await fill('qty', '2');
    await submit();
    const stock = (await workspace()).stock.find((r) => r.material === 'QA shop ply');
    assert.deepEqual([stock.price, stock.qty, stock.thickness], [55.25, 2, 18.25625]);
    await action('cabinet');
    await panel.locator('[name=moduleId]').selectOption(piece.id);
    await submit();
    currentPiece = (await project()).modules.find((m) => m.id === piece.id);
    assert.deepEqual([currentPiece.material, currentPiece.thickness], ['QA shop ply', 18.25625]);

    await nav('materials');
    await action('planner');
    await page.waitForURL('**/#planner');
    const settings = (await project()).settings;
    assert.deepEqual([settings.thickness, settings.width, settings.height], [18.25625, 2438.4, 1219.2]);
    await page.locator('#add').click();
    await fill('name', 'Ply offcut');
    await submit();
    const row = (await project()).parts.find((p) => p.name === 'Ply offcut');
    assert.deepEqual(
      [row.thickness, row.material, row.band, row.rotate],
      [18.25625, 'QA shop ply', 'Birch veneer', false],
    );

    await nav('projects');
    const [backup] = await Promise.all([page.waitForEvent('download'), action('backup')]);
    const doc = JSON.parse(await readFile(await backup.path(), 'utf8'));
    assert.equal(doc.customMaterials.find((m) => m.name === 'QA shop ply').finish, 'Stone blue');
    await nav('costs');
    await page.locator('[data-tab=proposal]').click();
    assert.equal(await page.locator('[data-action=share],[data-action=revoke]').count(), 0);
    const [offer] = await Promise.all([page.waitForEvent('download'), action('export-offer')]);
    const html = await readFile(await offer.path(), 'utf8');
    assert.equal(offer.suggestedFilename(), 'cubbie3d-offer.html');
    assert.match(html, /<article class="op-proposal"/);
    assert.match(html, /\$/);
    assert.doesNotMatch(html, /<script|<link/i);
    const units = page.locator('#measure-units');
    await units.selectOption('mm');
    assert.equal(await page.locator('[data-tab=proposal]').getAttribute('aria-current'), 'true');
    await nav('planner');
    const setup = page.locator('#setup');
    await setup.locator('[name=material]').fill('Unsaved blank name');
    await setup.locator('[name=width]').fill('23 3/4 in');
    await setup.locator('[name=strategy]').selectOption('long');
    await setup.locator('[name=useStock]').check();
    await units.selectOption('in');
    assert.equal(await setup.locator('[name=width]').inputValue(), '23 3/4');
    assert.equal(await setup.locator('[name=material]').inputValue(), 'Unsaved blank name');
    assert.equal(await setup.locator('[name=strategy]').inputValue(), 'long');
    assert.equal(await setup.locator('[name=useStock]').isChecked(), true);
    assert.equal((await project()).settings.width, 2438.4);
    await setup.locator('[name=width]').fill('unfinished');
    await units.selectOption('mm');
    assert.equal(await units.inputValue(), 'in');
    assert.equal(await setup.locator('[name=width]').inputValue(), 'unfinished');
    await setup.locator('[name=width]').fill('23 3/4');
    await units.selectOption('mm');
    assert.equal(await setup.locator('[name=width]').inputValue(), '603.25');

    await nav('assistant');
    await page.locator('.ai-form textarea').fill('Add an L-shaped kitchen');
    await page.locator('#ask').click();
    await page.getByRole('heading', { name: 'Proposed changes' }).waitFor();
    await units.selectOption('in');
    assert.equal(await page.locator('.ai-form textarea').inputValue(), 'Add an L-shaped kitchen');
    await page.getByRole('heading', { name: 'Proposed changes' }).waitFor();

    await nav('materials');
    await page.locator('[name=search]').fill('QA shop ply');
    await action('edit');
    // A user name can be identical to a translated navigation label.
    await fill('name', 'Kitchen');
    await submit();
    await page.locator('[name=search]').fill('Kitchen');
    await units.selectOption('mm');
    assert.equal(await page.locator('[name=search]').inputValue(), 'Kitchen');
    assert.equal(await page.getByRole('heading', { name: 'Kitchen', exact: true }).count(), 1);
    await nav('help');
    await page.locator('#interface-language').selectOption('es');
    await page.getByRole('button', { name: 'Antes del corte', exact: true }).waitFor();
    await nav('materials');
    await page.getByRole('heading', { name: 'Biblioteca de materiales' }).waitFor();
    await page.getByRole('heading', { name: 'Kitchen', exact: true }).waitFor();
    assert.equal(await page.locator('.mat-item strong').first().textContent(), 'Kitchen');
    assert.equal(await page.locator('.mat-detail dd').last().textContent(), '$55.25');
    await nav('designer');
    await page.locator('[data-d=Catalog]').first().click();
    await page.getByRole('button', { name: 'Cocina', exact: true }).waitFor();
    await nav('review');
    await page.getByRole('heading', { name: 'Antes del corte', exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log(
      'PASS personal projects, custom panels, cut-list review and focus, material recipes, stock, local backup and USD offer',
    );
  } finally {
    await context.close();
  }
}

// A separate browser context makes the pantry safe to test alongside real local projects.
export async function verifyDrawerPantry(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const nav = (id) => page.locator('#sidebar [data-nav="' + id + '"]').click();
    const dialog = page.locator('dialog[open]');
    const project = () =>
      page.evaluate(() => {
        const state = JSON.parse(localStorage.getItem('cubbie3d.workspace.v1'));
        return state.projects.find((p) => p.id === state.activeId);
      });
    await page.goto(url);
    await page.locator('#new-project').click();
    await dialog.locator('[name=name]').fill('Tall kitchen drawer pantry');
    await dialog.locator('[name=layout]').selectOption('drawerPantry');
    await dialog.locator('[type=submit]').click();
    await page.locator('#measure-units').selectOption('in');
    assert.equal(await page.locator('#ds-props input[name=height]').inputValue(), '84');
    const canvas = page.locator('canvas').first();
    const closed = await canvas.evaluate((c) => c.toDataURL());
    await page.getByRole('button', { name: 'Open fronts', exact: true }).click();
    await page.waitForFunction((image) => document.querySelector('canvas').toDataURL() !== image, closed);
    if (process.env.CUBBIE_PANTRY_OUTPUT) {
      await page.waitForFunction(
        () => document.querySelector('button[data-d=open]')?.getAttribute('aria-pressed') === 'true',
      );
      await canvas.screenshot({ path: process.env.CUBBIE_PANTRY_OUTPUT + '/pantry-open.png' });
    }
    await nav('review');
    await page.getByText('The cut list matches the current drawing.').waitFor();
    await page.getByText('Every current cut-list piece fits on a sheet.').waitFor();
    assert.equal((await project()).parts.length, 42);

    await nav('projects');
    const card = page.locator('.op-card').filter({ hasText: 'Tall kitchen drawer pantry' });
    await card.locator('[data-action=project-menu]').click();
    const saved = page.waitForEvent('download');
    await dialog.locator('[data-action=export]').click();
    const file = await saved;
    const json = JSON.parse(await readFile(await file.path(), 'utf8'));
    assert.equal(json.project.modules[0].type, 'drawerPantry');
    if (process.env.CUBBIE_PANTRY_OUTPUT)
      await file.saveAs(process.env.CUBBIE_PANTRY_OUTPUT + '/Tall kitchen drawer pantry.json');
    await page.keyboard.press('Escape');

    await page.locator('#new-project').click();
    await dialog.locator('[name=name]').fill('Pantry AI test');
    await dialog.locator('[type=submit]').click();
    await nav('assistant');
    await page
      .locator('textarea')
      .fill('Build a tall kitchen cabinet with 5 pull-out drawers 24 x 84 x 23 in');
    await page.locator('#ask').click();
    await page.locator('#apply-ai').click();
    const pantry = (await project()).modules[0];
    assert.deepEqual([pantry.type, pantry.drawers, pantry.height], ['drawerPantry', 5, 2133.6]);
    console.log('PASS tall pantry preset, 3D drawer movement, cut plan, export and AI with five drawers');
  } finally {
    await context.close();
  }
}

export async function verifyDoorRackPantry(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  try {
    await page.goto(url);
    await page.locator('#new-project').click();
    const dialog = page.locator('dialog[open]');
    const canvas = page.locator('canvas').first();
    const preview = () => canvas.evaluate((c) => c.toDataURL());
    const output = process.env.CUBBIE_PANTRY_OUTPUT;
    await dialog.locator('[name=name]').fill('Tall pantry with door racks');
    await dialog.locator('[name=layout]').selectOption('larderStorage');
    await dialog.locator('[type=submit]').click();
    await page.getByRole('heading', { name: 'Tall pantry with door racks', exact: true }).waitFor();
    const closed = await preview();
    if (output) await canvas.screenshot({ path: output + '/door-rack-pantry-closed.png' });
    await page.getByRole('button', { name: 'Open fronts', exact: true }).click();
    const opened = await preview();
    assert.notEqual(opened, closed);
    await page.getByRole('button', { name: 'Extend pantry drawers', exact: true }).click();
    assert.notEqual(await preview(), opened);
    if (output) await canvas.screenshot({ path: output + '/door-rack-pantry-open.png' });
    await page.locator('[data-nav=review]').click();
    await page.getByText('Every current cut-list piece fits on a sheet.').waitFor();
    await page.getByText('The cut list matches the current drawing.').waitFor();
    assert.equal(await page.locator('.review-section [data-focus]').count(), 1);
    await page.locator('[data-nav=projects]').click();
    await page
      .locator('.op-card')
      .filter({ hasText: 'Tall pantry with door racks' })
      .locator('[data-action=project-menu]')
      .click();
    const saved = page.waitForEvent('download');
    await dialog.locator('[data-action=export]').click();
    const file = await saved;
    const { project } = JSON.parse(await readFile(await file.path(), 'utf8'));
    assert.equal(project.modules[0].type, 'larderStorage');
    assert.equal(project.parts.length, 67);
    if (output) await file.saveAs(output + '/Tall pantry with door racks.json');
    await page.keyboard.press('Escape');
    await page.locator('[data-nav=designer]').click();
    await page.getByRole('button', { name: 'Extend pantry drawers', exact: true }).click();
    const before = await preview();
    await page.locator('[data-section="Individual storage dimensions"] > summary').click();
    await page.locator('[data-section="Shelves · column 1"] > summary').click();
    const shelf = page.locator('[name="storage:sh0-0:depth"]');
    await shelf.fill('14 3/4 in');
    await page.getByText('Live preview · Apply changes to save').waitFor();
    assert.notEqual(await preview(), before);
    const persisted = () =>
      page.evaluate(() => {
        const ws = JSON.parse(localStorage.getItem('cubbie3d.workspace.v1'));
        return ws.projects.find((p) => p.id === ws.activeId).modules[0].pantryStorage;
      });
    assert.equal(await persisted(), undefined);
    await page.getByRole('button', { name: 'Apply changes', exact: true }).click();
    assert.equal((await persisted())['sh0-0'].depth, 374.65);
    await page.reload();
    await page.locator('[data-section="Individual storage dimensions"] > summary').click();
    await page.locator('[data-section="Shelves · column 1"] > summary').click();
    assert.equal(await shelf.inputValue(), '374.65');
    await page.locator('[data-nav=planner]').click();
    const sheetSelect = page.locator('#sheet');
    const rackOption = sheetSelect.locator('option').filter({ hasText: '12.7 mm' });
    await sheetSelect.selectOption(await rackOption.getAttribute('value'));
    await page.getByText(/A matching offcut at least/).waitFor();
    await page.locator('[data-nav=stock]').click();
    await page.locator('[data-action=new-stock]').click();
    await dialog.locator('[name=kind]').selectOption('offcut');
    for (const [field, value] of Object.entries({
      name: 'Paint-grade MDF',
      width: '1220',
      height: '500',
      thickness: '12.7',
    }))
      await dialog.locator('[name=' + field + ']').fill(value);
    await dialog.locator('[type=submit]').click();
    await page.locator('[data-nav=planner]').click();
    await page.getByText('6 new · 0 from full-sheet stock · 1 offcut', { exact: true }).waitFor();
    const rackSupply = page.locator('.supply-panel tr').filter({ hasText: '12.7 mm' });
    assert.deepEqual(await rackSupply.locator('td').allTextContents(), [
      'Paint-grade MDF',
      '12.7 mm',
      '0',
      '0',
      '1',
    ]);
    assert.match(await rackOption.textContent(), /^Offcut/);
    await page.locator('[data-nav=designer]').click();
    await page.getByRole('button', { name: 'Documents', exact: true }).click();
    await page.getByRole('button', { name: 'Edit shelves and drawers', exact: true }).click();
    const count = page.locator('[data-storage-summary]');
    assert.equal(await count.textContent(), '4 upper shelves + 1 fixed shelf above the drawers');
    await page.getByRole('button', { name: 'Remove a shelf', exact: true }).click();
    await page.getByText('3 upper shelves + 1 fixed shelf above the drawers', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Save shelf and drawer changes', exact: true }).click();
    assert.equal(await count.textContent(), '3 upper shelves + 1 fixed shelf above the drawers');
    await page.locator('[data-nav=review]').click();
    await page.locator('[data-review=update]').click();
    await page.getByRole('heading', { name: 'Cut planner', exact: true }).waitFor();
    const after = await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('cubbie3d.workspace.v1'));
      return state.projects.find((p) => p.id === state.activeId);
    });
    assert.equal(after.parts.filter((r) => r.name.includes(' / Shelf 1.')).length, 3);
    assert.equal(after.parts.filter((r) => r.name.endsWith('/ Shelf above drawers')).length, 1);
    console.log('PASS pantry storage shortcut, five-to-four shelf edit and updated cut list');
  } finally {
    await page.close();
  }
}

export async function verifyRoomLayouts(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  try {
    await page.goto(url);
    const dialog = page.locator('dialog[open]');
    const project = () =>
      page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('cubbie3d.workspace.v1'));
        return s.projects.find((p) => p.id === s.activeId);
      });
    await page.locator('#new-project').click();
    await dialog.locator('[name=name]').fill('Acceptance bedroom');
    await dialog.locator('[name=layout]').selectOption('room:bedroom');
    await dialog.getByText('Room dimensions (mm)', { exact: true }).click();
    await dialog.locator('[name=roomWidth]').fill('4500');
    await dialog.locator('[type=submit]').click();
    await page.getByRole('button', { name: 'Floor plan', exact: true }).click();
    const prior = await project(),
      bed = prior.modules.find((m) => m.type === 'bedReference');
    const item = dialog.locator('[data-floor-item]').filter({ hasText: 'Bed' });
    assert.match(await item.getAttribute('transform'), /^translate\(1450 /);
    await item.focus();
    await page.keyboard.press('ArrowRight');
    assert.match(await item.getAttribute('transform'), /^translate\(1475 /);
    const chest = dialog.locator('[data-floor-item]').filter({ hasText: 'Chest of drawers' });
    const beforeDrag = await chest.getAttribute('transform');
    const rect = await chest.boundingBox();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2 + 20, { steps: 4 });
    await page.mouse.up();
    assert.notEqual(await chest.getAttribute('transform'), beforeDrag);
    assert.equal((await project()).modules.find((m) => m.id === bed.id).x, 1450);
    await dialog.getByRole('button', { name: 'Apply layout' }).click();
    assert.equal((await project()).modules.find((m) => m.id === bed.id).x, 1475);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.equal((await project()).modules.find((m) => m.id === bed.id).x, 1450);
    assert.equal(prior.parts.filter((row) => row.moduleId === bed.id).length, 0);
    const canvas = page.locator('canvas').first();
    const overview = await canvas.evaluate((c) => c.toDataURL());
    await page.getByRole('button', { name: 'Room', exact: true }).click();
    assert.notEqual(await canvas.evaluate((c) => c.toDataURL()), overview);
    if (process.env.CUBBIE_QA_IMAGES) {
      await page.getByRole('button', { name: 'Room', exact: true }).click();
      await canvas.screenshot({ path: process.env.CUBBIE_QA_IMAGES + '/cubbie-bedroom.png' });
      await page.getByRole('button', { name: 'Floor plan', exact: true }).click();
      await dialog.screenshot({ path: process.env.CUBBIE_QA_IMAGES + '/cubbie-bedroom-floor.png' });
    }
    if (await dialog.count()) await page.keyboard.press('Escape');
    await page
      .getByRole('button', { name: /Fitted wardrobe/ })
      .first()
      .click();
    await page.getByRole('button', { name: 'Edit shelves and drawers', exact: true }).click();
    const shelves = page.locator('#ds-props [name=shelves]');
    const original = Number(await shelves.inputValue());
    await page.getByRole('button', { name: 'Add a shelf', exact: true }).click();
    assert.equal(Number(await shelves.inputValue()), original + 1);
    await page.getByRole('button', { name: 'Remove a shelf', exact: true }).click();
    assert.equal(Number(await shelves.inputValue()), original);
    await page.getByRole('button', { name: 'Add a drawer', exact: true }).click();
    await page.getByText('Doors and drawers', { exact: true }).click();
    await page.locator('#ds-props [name=drawersBehindDoors]').check();
    await page.getByText('Door design', { exact: true }).click();
    await page.locator('#ds-props [name=doorStyle]').selectOption('shaker');
    await page.locator('#ds-props [name=doorBorder]').fill('2 in');
    await page.getByRole('button', { name: 'Apply changes', exact: true }).click();
    const savedWardrobe = (await project()).modules.find((m) => m.type === 'wardrobe');
    assert.deepEqual(
      [
        savedWardrobe.drawers,
        savedWardrobe.drawersBehindDoors,
        savedWardrobe.doorStyle,
        savedWardrobe.doorBorder,
      ],
      [1, true, 'shaker', 50.8],
    );
    console.log('PASS room starter, editable floor plan, storage counts and custom Shaker fronts');
  } finally {
    await page.close();
  }
}

export async function verifyDoorReadyBase(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  try {
    const dialog = page.locator('dialog[open]');
    const project = () =>
      page.evaluate(() => {
        const ws = JSON.parse(localStorage.getItem('cubbie3d.workspace.v1'));
        return ws.projects.find((p) => p.id === ws.activeId);
      });
    await page.goto(url);
    await page.locator('#new-project').click();
    await dialog.locator('[name=name]').fill('Open pull-out base');
    await dialog.locator('[name=layout]').selectOption('openPulloutBase');
    await dialog.locator('[type=submit]').click();
    const cabinet = (await project()).modules[0];
    assert.deepEqual([cabinet.doorsDeferred, cabinet.drawers, cabinet.doors], [true, 2, 2]);
    await page.getByRole('button', { name: 'Extend interior drawers' }).click();
    const canvas = page.locator('canvas').first();
    const image = await canvas.evaluate((c) => c.toDataURL());
    const output = process.env.CUBBIE_DOOR_READY_OUTPUT;
    if (output) await canvas.screenshot({ path: output + '/open-pullout-base.png' });
    await page.getByRole('button', { name: 'Open fronts', exact: true }).click();
    await page.getByText('Doors and drawers', { exact: true }).click();
    await page.getByRole('checkbox', { name: 'Leave doors off for now' }).uncheck();
    await page.getByText('Live preview · Apply changes to save').waitFor();
    assert.notEqual(await canvas.evaluate((c) => c.toDataURL()), image);
    if (output) await canvas.screenshot({ path: output + '/pullout-base-with-doors.png' });
    await page.getByRole('button', { name: 'Apply changes', exact: true }).click();
    await page.locator('[data-nav=review]').click();
    await page.getByText(/2 missing.*design rows/).waitFor();
    await page.locator('[data-review=update]').click();
    await page.getByRole('heading', { name: 'Cut planner', exact: true }).waitFor();
    assert.equal((await project()).parts.filter((row) => /\/ Door [12]$/.test(row.name)).length, 2);
    await page.locator('[data-nav=designer]').click();
    await page.getByText('Doors and drawers', { exact: true }).click();
    await page.getByRole('checkbox', { name: 'Leave doors off for now' }).check();
    await page.getByRole('button', { name: 'Apply changes', exact: true }).click();
    await page.locator('[data-nav=review]').click();
    await page.getByText(/2 obsolete.*design rows/).waitFor();
    await page.locator('[data-review=update]').click();
    await page.getByRole('heading', { name: 'Cut planner', exact: true }).waitFor();
    assert.equal((await project()).parts.filter((row) => /\/ Door [12]$/.test(row.name)).length, 0);
    if (output) {
      await page.locator('[data-nav=projects]').click();
      await page
        .locator('.op-card')
        .filter({ hasText: 'Open pull-out base' })
        .locator('[data-action=project-menu]')
        .click();
      const download = page.waitForEvent('download');
      await dialog.locator('[data-action=export]').click();
      await (await download).saveAs(output + '/Open pull-out base.json');
    }
    console.log('PASS open pull-out base, live door preview, and phase-specific cut list');
  } finally {
    await page.close();
  }
}

export async function verifyPantryLayouts(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  try {
    const dialog = page.locator('dialog[open]');
    await page.goto(url);
    await page.locator('#new-project').click();
    await dialog.locator('[name=name]').fill('Half-height pantry test');
    await dialog.locator('[name=layout]').selectOption('splitPantry');
    await dialog.locator('[type=submit]').click();
    await page.getByRole('button', { name: 'Edit shelves and drawers', exact: true }).click();
    const layout = page.getByRole('combobox', { name: 'Pantry layout' });
    const canvas = page.locator('canvas').first();
    const snapshot = () => canvas.evaluate((c) => c.toDataURL());
    const split = await snapshot();
    await layout.selectOption('open');
    await page.getByText('0 upper shelves', { exact: true }).waitFor();
    const open = await snapshot();
    assert.notEqual(open, split);
    assert.equal(await page.locator('#ds-props [name=shelves]').isVisible(), false);
    assert.equal(await page.locator('#ds-props [name=pantryDrawerZone]').isVisible(), true);
    await layout.selectOption('drawers');
    await page.locator('#ds-props [name=drawers]').fill('6');
    await page.locator('#ds-props [name=pantryDrawerZone]').waitFor({ state: 'hidden' });
    assert.notEqual(await snapshot(), open);
    await page.getByRole('button', { name: 'Save shelf and drawer changes', exact: true }).click();
    await page.getByText('Individual storage dimensions', { exact: true }).click();
    await page.getByText('Drawers · column 1', { exact: true }).click();
    assert.equal(await page.locator('[name="storage:full-df0-5:height"]').count(), 1);
    await page.locator('[data-nav=review]').click();
    await page.locator('[data-review=update]').click();
    await page.getByRole('heading', { name: 'Cut planner' }).waitFor();
    const titles = await page.locator('.part-panel tbody tr td:first-child').allTextContents();
    assert.equal(titles.filter((s) => s.includes('/ Shelf ')).length, 0);
    assert.equal(titles.filter((s) => s.includes('/ Drawer bottom')).length, 6);
    console.log('PASS tall pantry layout switching, live preview and six full-height pull-out boxes');
  } finally {
    await page.close();
  }
}

export async function verifyBuyingList(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  try {
    await page.goto(url);
    await page.locator('#new-project').click();
    const dialog = page.locator('dialog[open]');
    await dialog.locator('[name=name]').fill('Personal material budget');
    await dialog.locator('[name=layout]').selectOption('splitPantry');
    await dialog.locator('[type=submit]').click();
    await page.locator('[data-nav=assistant]').click();
    await page.locator('textarea').fill('How much will this cost?');
    await page.locator('#ask').click();
    const list = page.locator('.buying-panel');
    await list.getByRole('heading', { name: 'Material buying list', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Download shopping_list.json', exact: true }).waitFor();
    assert.equal(await page.locator('#apply-ai').count(), 0);
    await list.locator('[name=area]').fill('02139');
    await list.getByRole('button', { name: 'Set search area' }).click();
    const row = list.getByRole('row').filter({ hasText: 'Paint-grade MDF' }).first();
    const research = await row.getByRole('link', { name: 'Search prices' }).getAttribute('href');
    assert.match(new URL(research).searchParams.get('q'), /Paint-grade MDF.*02139/);
    assert.match(
      await row.getByRole('link', { name: 'Nearby suppliers' }).getAttribute('href'),
      /google\.com\/maps\/search/,
    );
    assert.equal((await page.getByText('Quote needed', { exact: true }).count()) > 0, true);
    await row.getByRole('button', { name: 'Enter quote' }).click();
    await dialog.locator('[name=supplier]').fill('Sample neighborhood lumberyard');
    await dialog.locator('[name=price]').fill('42.50');
    await dialog.locator('[name=url]').fill('https://example.test/mdf');
    await dialog.getByRole('button', { name: 'Save quote' }).click();
    await row.getByText('Local quote', { exact: false }).waitFor();
    assert.match(await row.innerText(), /\$42\.50/);
    await page.reload();
    await page.locator('#buying-list').click();
    assert.equal(await list.locator('[name=area]').inputValue(), '02139');
    assert.equal(
      await row.getByRole('link', { name: 'Sample neighborhood lumberyard' }).getAttribute('href'),
      'https://example.test/mdf',
    );
    const popupPromise = page.waitForEvent('popup');
    await list.getByRole('button', { name: 'Print buying list', exact: true }).click();
    const popup = await popupPromise;
    await popup.getByRole('heading', { name: 'Material buying list' }).waitFor();
    const pdf = await popup.pdf();
    assert.match(pdf.subarray(0, 5).toString(), /%PDF-/);
    await popup.close();
    await page.setViewportSize({ width: 390, height: 840 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    console.log('PASS AI material budget, location-aware links, USD quote persistence and printout');
  } finally {
    await page.close();
  }
}
