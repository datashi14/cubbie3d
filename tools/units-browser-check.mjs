import assert from 'node:assert/strict';

export async function verifyUnits(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const nav = (view) => page.locator('#sidebar [data-nav="' + view + '"]').click();
  const dialog = page.locator('dialog[open]');
  const fill = (form, name, value) => form.locator('[name="' + name + '"]').fill(value);
  const submit = (form) => form.locator('[type=submit]').click();
  const workspace = () => page.evaluate(() => JSON.parse(localStorage.getItem('cubbie3d.workspace.v1')));
  const active = (state) => state.projects.find((p) => p.id === state.activeId);
  const units = page.locator('#measure-units');
  try {
    await page.goto(url + '/#planner');
    await units.selectOption('in');
    await page.locator('#add').click();
    await fill(dialog, 'name', 'Fractional shelf');
    await fill(dialog, 'width', '24 3/4');
    await fill(dialog, 'height', '12');
    await fill(dialog, 'thickness', '1/0');
    await submit(dialog);
    assert.ok(await dialog.isVisible());
    assert.match(
      await dialog.locator('[name=thickness]').evaluate((e) => e.validationMessage),
      /Enter a length/,
    );
    await fill(dialog, 'thickness', '3/4');
    await submit(dialog);
    const row = page.getByRole('row').filter({ hasText: 'Fractional shelf' });
    assert.match(await row.innerText(), /24 3\/4 × 12/);
    const original = active(await workspace()).parts.find((p) => p.name === 'Fractional shelf');
    assert.deepEqual([original.width, original.height, original.thickness], [628.65, 304.8, 19.05]);
    const setup = page.locator('#setup');
    await fill(setup, 'width', '96');
    await fill(setup, 'height', '48');
    await fill(setup, 'kerf', '1/8');
    await fill(setup, 'margin', '1/4');
    await setup.locator('button').click();
    await page.locator('svg.sheet-drawing').first().waitFor();
    assert.ok((await page.locator('svg.sheet-drawing').first().textContent()).includes('96 in'));
    await units.selectOption('mm');
    assert.match(await row.innerText(), /628.65 × 304.8/);
    assert.deepEqual(
      active(await workspace()).parts.find((p) => p.id === original.id),
      original,
    );
    await units.selectOption('in');
    await page.reload();
    assert.equal(await units.inputValue(), 'in');
    assert.equal(await setup.locator('[name=kerf]').inputValue(), '1/8');

    await nav('designer');
    await page.locator('[data-d=roomEdit]').click();
    await fill(dialog, 'width', '150 1/4');
    await submit(dialog);
    assert.equal(active(await workspace()).room.width, 3816.35);
    await page.getByRole('button', { name: 'Add cabinet', exact: true }).click();
    await fill(dialog, 'name', 'Fractional base');
    await submit(dialog);
    const props = page.locator('#ds-props');
    const width = props.locator('[name=width]');
    await width.fill('32 1/4');
    const thickness = props.locator('[name=thickness]');
    const section = thickness.locator('xpath=ancestor::details[1]');
    if (!(await thickness.isVisible())) await section.locator('summary').click();
    await thickness.fill('3/4');
    await submit(props);
    const cabinet = active(await workspace()).modules.find((m) => m.name === 'Fractional base');
    assert.deepEqual([cabinet.width, cabinet.thickness, cabinet.cutPrecision], [819.15, 19.05, 'exact']);

    await nav('stock');
    await page.locator('[data-action=new-stock]').click();
    await fill(dialog, 'name', 'Fractional board');
    await fill(dialog, 'width', '48');
    await fill(dialog, 'height', '96');
    await fill(dialog, 'thickness', '3/4');
    await submit(dialog);
    const stockRow = page.getByRole('row').filter({ hasText: 'Fractional board' });
    assert.match(await stockRow.innerText(), /48 × 96 × 3\/4/);
    await units.selectOption('mm');
    assert.match(await stockRow.innerText(), /1219.2 × 2438.4 × 19.05/);
    assert.deepEqual(errors, []);
    console.log('PASS fractions, exact dimensional persistence, cut diagram, cabinet/room inputs and stock');
  } finally {
    await page.close();
  }
}
