// Optional browser acceptance suite. Launches its own loopback instance and empty DB.
import assert from 'node:assert/strict';
import { verifyShopOutputs } from './shop-browser-check.mjs';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { createRequire } from 'node:module';

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  throw new Error('Install the optional Playwright test runner and Chromium. See docs/browser-check.md.');
}
const root = fileURLToPath(new URL('..', import.meta.url));
const dir = await mkdtemp(join(tmpdir(), 'cubbie3d-ui-'));
const usd = (value, locale = 'en') =>
  new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
  }).format(value);

async function verifyProposalCurrency(article, locale) {
  const delivery = article.getByRole('row').filter({ hasText: 'QA delivery' });
  assert.equal(await delivery.locator('td').last().textContent(), usd(45.5, locale));
  assert.doesNotMatch(await article.innerText(), /€|\bEUR\b/);
}

async function verifyCurrencyMigration(browser, url, workspace, oldPrice) {
  const legacy = structuredClone(workspace);
  legacy.terms.currency = 'EUR';
  legacy.stock = [
    {
      id: 'legacy-board',
      kind: 'sheet',
      name: 'Legacy board',
      material: 'Legacy board',
      width: 1220,
      height: 2440,
      thickness: 18,
      qty: 1,
      price: oldPrice,
    },
  ];
  legacy.catalog = [];
  legacy.snapshots = {};
  for (const project of legacy.projects) delete project.offer;

  const page = await browser.newPage();
  await page.goto(url + '/#stock');
  await page.locator('.ops').waitFor();
  await page.evaluate((data) => localStorage.setItem('cubbie3d.workspace.v1', JSON.stringify(data)), legacy);
  await page.reload();
  const conversion = page.locator('[data-action=convert-usd]');
  if (oldPrice) {
    await conversion.click();
    const form = page.locator('dialog[open] form');
    await form.locator('[name=rate0]').fill('1.2');
    await form.locator('[type=submit]').click();
  }
  const board = page.getByRole('row').filter({ hasText: 'Legacy board' });
  await board.waitFor();
  assert.equal(await conversion.count(), 0);
  assert.ok((await board.innerText()).includes(usd(oldPrice * 1.2)));
  await page.reload();
  await board.waitFor();
  assert.ok((await board.innerText()).includes(usd(oldPrice * 1.2)));
  await page.close();
}

let browser, server, exit;
try {
  server = spawn(
    process.env.PYTHON || 'python3',
    ['server/app.py', '--port', '0', '--db', join(dir, 'qa.sqlite3')],
    {
      cwd: root,
      env: { ...process.env, CUBBIE_AI_MODEL: '', CUBBIE3D_ORIGIN: '' },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  exit = once(server, 'exit');
  const reader = createInterface({ input: server.stdout });
  const [message] = await Promise.race([
    once(reader, 'line'),
    exit.then(() => {
      throw Error('Test server exited before startup.');
    }),
  ]);
  reader.close();
  const url = message.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(url, 'Expected a loopback URL from the server');
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CUBBIE_BROWSER ? { executablePath: process.env.CUBBIE_BROWSER } : {}),
  });
  await verifyShopOutputs(browser, url);
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(10000);
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.message));
  const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).click();
  const panel = page.locator('dialog[open]');
  const formSubmit = () => panel.locator('button[type=submit]').click();
  const action = (id) =>
    page
      .locator('[data-action="' + id + '"]')
      .first()
      .click();
  async function navigate(view) {
    await page.locator('#sidebar [data-nav="' + view + '"]').click();
  }
  await page.goto(url);
  if (process.env.CUBBIE_QA_IMAGES) {
    await page.locator('.sheet-drawing').first().waitFor();
    await page.screenshot({ path: join(process.env.CUBBIE_QA_IMAGES, 'cubbie-desktop.png'), fullPage: true });
  }
  await click('Add part');
  await panel.locator('[name=name]').fill('Acceptance shelf');
  await formSubmit();
  await page
    .getByRole('cell', { name: /Acceptance shelf/ })
    .first()
    .waitFor();
  await page.reload();
  await page
    .getByRole('cell', { name: /Acceptance shelf/ })
    .first()
    .waitFor();
  console.log('PASS cut map and browser persistence');
  await navigate('designer');
  await click('Add cabinet');
  await panel.locator('[name=name]').fill('Acceptance cabinet');
  await formSubmit();
  await page.locator('canvas').first().waitFor();
  await page
    .getByText(/Acceptance cabinet/)
    .first()
    .waitFor();
  await click('Open fronts');
  console.log('PASS add and inspect a cabinet');
  await navigate('stock');
  await action('new-stock');
  await panel.locator('[name=name]').fill('Birch plywood');
  await panel.locator('[name=price]').fill('42.00');
  await formSubmit();
  const inventoryRow = page.getByRole('row').filter({ hasText: 'Birch plywood' }).first();
  await inventoryRow.waitFor();
  assert.ok((await inventoryRow.innerText()).includes(usd(42)));
  await action('recover');
  console.log('PASS stock and offcut recovery');
  await navigate('costs');
  const subtotal = page.locator('.op-stat').filter({ hasText: 'Priced subtotal' });
  assert.match(await subtotal.innerText(), /\$[1-9][\d,]*\.\d{2}/);
  assert.doesNotMatch(await page.locator('#content').innerText(), /€|\bEUR\b/);
  await page.locator('[data-tab=catalog]').click();
  await action('import-prices');
  await panel.locator('textarea').fill('sku,name,pack_qty,pack_price\nACCEPT,QA hinge,5,12.50');
  await formSubmit();
  await page.getByText('QA hinge', { exact: true }).waitFor();
  assert.ok((await page.getByRole('row').filter({ hasText: 'QA hinge' }).innerText()).includes(usd(12.5)));
  await action('terms');
  await panel.locator('[name=language]').selectOption('de');
  await formSubmit();
  await page.locator('[data-tab=proposal]').click();
  await action('client');
  await panel.locator('[name=client]').fill('QA customer');
  await formSubmit();
  await action('new-option');
  await panel.locator('[name=name]').fill('Oak alternative');
  await panel.locator('[name=extras]').fill('QA delivery | 45.50');
  await formSubmit();
  await page.getByRole('heading', { name: 'Oak alternative', exact: true }).waitFor();
  await page.locator('img.op-design-photo').waitFor();
  await verifyProposalCurrency(page.locator('.op-proposal'), 'de');
  console.log('PASS USD stock, supplier prices, job estimate and German-language proposal');
  const workspace = await page.evaluate(() => JSON.parse(localStorage.getItem('cubbie3d.workspace.v1')));
  await verifyCurrencyMigration(browser, url, workspace, 20);
  await verifyCurrencyMigration(browser, url, workspace, 0);
  console.log('PASS legacy EUR conversion, persistence and empty-price migration');
  await navigate('projects');
  await action('project-menu');
  await panel.locator('[data-action=snapshot]').click();
  await page
    .getByText(/1 saved revision/)
    .first()
    .waitFor();
  const downloading = page.waitForEvent('download');
  await action('backup');
  assert.match((await downloading).suggestedFilename(), /workspace\.json$/);
  console.log('PASS local revision and workspace download');
  await navigate('assistant');
  await page.locator('textarea').fill('Add a bookcase 900 x 1800 x 320');
  await page.locator('#ask').click();
  await page.locator('#apply-ai').click();
  await page.locator('#undo-ai').click();
  await page.locator('textarea').fill('Export drilling cards');
  await page.locator('#ask').click();
  const reportDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download drilling-cards.html' }).click();
  assert.match((await reportDownload).suggestedFilename(), /drilling-cards.html/);
  assert.equal(await page.locator('#apply-ai').count(), 0);
  console.log('PASS assistant preview, apply, undo and read-only shop export');
  await navigate('help');
  await page.locator('#interface-language').selectOption('de');
  await page.locator('#sidebar [data-nav=planner]').getByText('Zuschnittplanung', { exact: true }).waitFor();
  await navigate('planner');
  await page.getByRole('heading', { name: 'Zuschnittplanung', exact: true }).waitFor();
  await navigate('help');
  await page.locator('#interface-language').selectOption('pl');
  await page.waitForFunction(() => document.documentElement.lang === 'pl');
  await page.locator('#interface-language').selectOption('en');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  console.log('PASS language switching and translated navigation');
  await page.locator('#profile').click();
  await page
    .getByRole('heading', { name: /Private library/ })
    .first()
    .waitFor();
  await page.locator('[data-action=toggle]').click();
  await page.locator('[name=name]').fill('UI acceptance');
  await page.locator('[name=email]').fill('acceptance@example.test');
  await page.locator('[name=password]').fill('acceptance temporary fixture');
  await page.locator('[data-auth] button[type=submit]').click();
  await action('save');
  await page.locator('.library-item').first().waitFor();
  await navigate('costs');
  await page.locator('[data-tab=proposal]').click();
  await action('share');
  const sharedLink = page.getByRole('link', { name: 'Open customer link' });
  await sharedLink.waitFor();
  const sharedUrl = new URL(await sharedLink.getAttribute('href'), url).href;
  const viewer = await browser.newPage();
  await viewer.addInitScript(() => {
    window.print = () => {};
  });
  await viewer.goto(sharedUrl);
  await viewer.getByRole('heading', { name: 'Oak alternative' }).waitFor();
  await viewer.locator('canvas').waitFor();
  await verifyProposalCurrency(viewer.locator('.op-proposal'), 'de');
  await viewer.locator('[data-action=print]').click();
  const printable = viewer.frameLocator('iframe[title="Proposal print preview"]').locator('.op-proposal');
  await printable.waitFor({ state: 'attached' });
  await verifyProposalCurrency(printable, 'de');
  await viewer.close();
  await action('revoke');
  await sharedLink.waitFor({ state: 'detached' });
  console.log('PASS private project save and revocable public proposal with a 3D viewer');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#menu').click();
  await navigate('planner');
  await page.getByRole('heading', { name: 'Cut planner' }).waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
    false,
    'Mobile document overflows viewport',
  );
  if (process.env.CUBBIE_QA_IMAGES) {
    await page.reload();
    await page.locator('.sheet-drawing').first().waitFor();
    await page.screenshot({
      path: join(process.env.CUBBIE_QA_IMAGES, 'cubbie-mobile.png'),
      fullPage: true,
      animations: 'disabled',
    });
  }
  assert.deepEqual(failures, []);
  console.log('PASS account screen and mobile navigation');
} finally {
  await browser?.close();
  if (server?.exitCode === null) {
    server.kill();
    await exit;
  }
  await rm(dir, { recursive: true, force: true });
}
