// Working prices use USD. Older workspaces stored the unit once in workshop terms.
export const quoteCurrency = 'USD';
export const unknownCurrency = 'unrecorded';

export function fixedAmounts(offer) {
  const result = [];
  for (const option of offer?.options || []) {
    if (option.discountType === 'fixed') result.push([option, 'discount', 1e10]);
    for (const extra of option.extras || []) result.push([extra, 'amount', 1e10]);
  }
  return result;
}

function projectsAndRevisions(state) {
  return [
    ...(state.projects || []),
    ...Object.values(state.snapshots || {})
      .flat()
      .map((s) => s.project),
  ];
}

export function workspacePriceCurrency(state) {
  if (state.terms?.currency) return state.terms.currency;
  const hasUntypedPrices =
    (state.stock || []).some((row) => Number(row.price) > 0) ||
    (state.catalog || []).some((row) => Number(row.packPrice) > 0) ||
    projectsAndRevisions(state).some(
      (p) => !p?.offer?.currency && fixedAmounts(p?.offer).some(([row, key]) => Number(row[key]) > 0),
    );
  return hasUntypedPrices ? unknownCurrency : quoteCurrency;
}

function pricingGroups(state) {
  const source = workspacePriceCurrency(state);
  const groups = [
    {
      source,
      entries: [
        ...(state.stock || []).map((row) => [row, 'price', 1e12]),
        ...(state.catalog || []).map((row) => [row, 'packPrice', 1e10]),
      ],
    },
  ];
  const projects = projectsAndRevisions(state);
  const offers = new Set(projects.map((project) => project?.offer).filter(Boolean));
  for (const offer of offers)
    groups.push({ source: offer.currency || source, entries: fixedAmounts(offer), offer });
  return groups;
}

export function legacyCurrencies(state) {
  return [
    ...new Set(
      pricingGroups(state)
        .filter(
          (group) =>
            group.source !== quoteCurrency && group.entries.some(([row, key]) => Number(row[key]) > 0),
        )
        .map((group) => group.source),
    ),
  ];
}

export function convertPricingToUsd(state, rates = {}, persist = () => true) {
  const groups = pricingGroups(state),
    changes = [];
  const update = (object, key, value) => {
    if (object[key] !== value)
      changes.push({ object, key, previous: object[key], exists: Object.hasOwn(object, key), value });
  };
  for (const group of groups) {
    if (group.source !== quoteCurrency) {
      const rate = Number(rates[group.source]);
      for (const [row, key, limit] of group.entries) {
        if (!(Number(row[key]) > 0)) continue;
        if (!Number.isFinite(rate) || rate <= 0)
          throw Error('Enter a positive conversion rate for ' + group.source + '.');
        const value = Number((Number(row[key]) * rate).toPrecision(15));
        if (!Number.isFinite(value) || value <= 0 || value > limit)
          throw Error('The converted price is outside the supported range.');
        update(row, key, value);
      }
    }
    if (group.offer) update(group.offer, 'currency', quoteCurrency);
  }
  update(state.terms, 'currency', quoteCurrency);
  if (!changes.length) return;
  for (const change of changes) change.object[change.key] = change.value;
  try {
    if (persist() === false) throw Error('The price conversion could not be saved.');
  } catch (error) {
    for (const c of changes.reverse()) {
      if (c.exists) c.object[c.key] = c.previous;
      else delete c.object[c.key];
    }
    throw error;
  }
}

export function requireUsd(code) {
  if (code && code !== quoteCurrency)
    throw Error('Convert saved prices to USD in Costs & proposals before preparing a quote.');
}
