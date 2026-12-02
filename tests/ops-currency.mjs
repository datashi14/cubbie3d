import test from 'node:test';
import assert from 'node:assert/strict';
import { costJob, purchaseCost, makeProposal, defaultOption, baseTerms } from '../public/ops-model.js';
import { cash } from '../public/ops-ui.js';
import { documentHtml, customerSnapshot, languages } from '../public/ops-proposal.js';
import { decodeProject, backupWorkspace, decodeWorkspace } from '../public/ops-backup.js';
import { convertPricingToUsd, legacyCurrencies, unknownCurrency } from '../public/ops-currency.js';
const project = (id, discountType = 'fixed') => ({
  id,
  name: id,
  parts: [],
  modules: [],
  offer: {
    options: [
      {
        ...defaultOption(baseTerms),
        name: 'Basic',
        discountType,
        discount: 5,
        extras: [{ name: 'Delivery', amount: 10 }],
      },
    ],
  },
});
const pricedFixture = () => ({
  terms: { ...baseTerms, currency: 'EUR' },
  stock: [
    { id: 's', name: 'Wood', kind: 'sheet', width: 100, height: 200, qty: 1, price: 20 },
    { id: 'o', name: 'Wood', kind: 'offcut', width: 10, height: 30, qty: 2, price: null },
  ],
  catalog: [{ sku: 'A', name: 'Hinge', packPrice: 50, packQty: 2 }],
  projects: [project('Desk'), project('Door', 'percent')],
  activeId: 'Desk',
  snapshots: { Desk: [{ id: 'rev', at: '2026-01-01T00:00:00Z', project: project('Draft') }] },
});

test('prices, reports and shared proposal documents use USD in every supported language', () => {
  assert.equal(baseTerms.currency, 'USD');
  assert.equal(cash(5), '$5.00');
  const cost = costJob({
    hardware: [{ sku: 'A', name: 'Hinge', qty: 1 }],
    catalog: [{ sku: 'A', packPrice: 10, packQty: 1 }],
  });
  assert.equal(cost.currency, 'USD');
  assert.equal(purchaseCost(cost, { sheets: [] }, []).currency, 'USD');
  for (const language of Object.keys(languages)) {
    const proposal = makeProposal(
      'Desk',
      cost,
      [{ ...defaultOption(baseTerms), markup: 0, labor: 0 }],
      {},
      { language },
    );
    const published = customerSnapshot({ name: 'Desk' }, proposal);
    assert.equal(published.proposal.currency, 'USD');
    const text = documentHtml(published.proposal);
    assert.ok(
      text.includes(new Intl.NumberFormat(language, { currency: 'USD', style: 'currency' }).format(10)),
    );
    assert.ok(!text.includes('€'));
  }
});

test('non-USD working prices require a rate; issued historical documents retain their currency', () => {
  assert.throws(() => costJob({ terms: { currency: 'EUR' } }), /USD/);
  assert.throws(() => makeProposal('X', { rows: [], missing: [], currency: 'EUR' }, []), /USD/);
  assert.throws(() => makeProposal('X', { rows: [], missing: [] }, [], { currency: 'EUR' }), /USD/);
  const historical = makeProposal('X', { rows: [], missing: [] }, [defaultOption(baseTerms)]);
  historical.currency = 'EUR';
  assert.match(documentHtml(historical), /€/);
  delete historical.currency;
  assert.match(documentHtml(historical), /€/);
});

test('converts legacy stock, catalogue and fixed amounts including revisions once', () => {
  const s = pricedFixture();
  s.projects[0].offer.share = { token: 'old-snapshot' };
  assert.deepEqual(legacyCurrencies(s), ['EUR']);
  convertPricingToUsd(s, { EUR: 1.2 });
  assert.equal(s.terms.currency, 'USD');
  assert.equal(s.stock[0].price, 24);
  assert.equal(s.stock[1].price, null);
  assert.equal(s.catalog[0].packPrice, 60);
  assert.equal(s.catalog[0].packQty, 2);
  const [fixed, percent] = s.projects.map((p) => p.offer.options[0]);
  assert.equal(fixed.discount, 6);
  assert.equal(percent.discount, 5);
  assert.equal(percent.extras[0].amount, 12);
  assert.equal(s.snapshots.Desk[0].project.offer.options[0].discount, 6);
  assert.equal(s.projects[0].offer.share.token, 'old-snapshot');
  assert.deepEqual(legacyCurrencies(s), []);
  const copy = structuredClone(s);
  convertPricingToUsd(s, { EUR: 1.2 });
  assert.deepEqual(s, copy);
});

test('an empty legacy workspace changes without rates and invalid or unsaved conversions leave amounts intact', () => {
  const empty = { terms: { currency: 'EUR' }, stock: [{ price: null }], projects: [] };
  convertPricingToUsd(empty);
  assert.equal(empty.terms.currency, 'USD');
  const s = pricedFixture(),
    old = structuredClone(s);
  for (const rate of [undefined, 0, Infinity, -1, 1e200]) {
    assert.throws(() => convertPricingToUsd(s, { EUR: rate }));
    assert.deepEqual(s, old);
  }
  assert.throws(() => convertPricingToUsd(s, { EUR: 1.5 }, () => false), /saved/);
  assert.deepEqual(s, old);
});

test('legacy project imports require units while workspace backups retain known currencies', () => {
  const p = project('Desk'),
    other = decodeProject(JSON.stringify(p));
  assert.equal(other.offer.currency, unknownCurrency);
  const s = { ...pricedFixture(), projects: [p, other] };
  const backed = decodeWorkspace(JSON.stringify(backupWorkspace(s)));
  assert.deepEqual(legacyCurrencies(backed).sort(), ['EUR', unknownCurrency].sort());
  const original = structuredClone(backed);
  assert.throws(() => convertPricingToUsd(backed, { EUR: 1.25 }));
  assert.deepEqual(backed, original);
  convertPricingToUsd(backed, { EUR: 1.25, [unknownCurrency]: 2 });
  assert.equal(backed.projects[0].offer.options[0].discount, 6.25);
  assert.equal(backed.projects[1].offer.options[0].discount, 10);
});

test('a priced workspace with missing unit metadata stays unpriced in USD until the owner supplies a rate', () => {
  const old = backupWorkspace(pricedFixture());
  delete old.terms.currency;
  old.projects.forEach((p) => delete p.offer.currency);
  const state = decodeWorkspace(JSON.stringify(old));
  assert.equal(state.terms.currency, unknownCurrency);
  const restored = decodeWorkspace(JSON.stringify(backupWorkspace(state)));
  assert.equal(restored.terms.currency, unknownCurrency);
  assert.throws(() => costJob({ terms: restored.terms }), /USD/);
  convertPricingToUsd(restored, { [unknownCurrency]: 1.25 });
  assert.equal(restored.stock[0].price, 25);
  assert.equal(restored.projects[0].offer.options[0].extras[0].amount, 12.5);
});
