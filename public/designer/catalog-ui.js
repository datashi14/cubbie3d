import { catalogGroups, catalogName, featuredItems, modulesForItem } from './catalog.js';
import { buildModule } from './model.js';
import { createView } from './view.js';
import { esc } from './documents.js';

export function designCatalog() {
  const images = new Map();
  let search = '',
    pageNumber = 0;
  function tile(key, savedModules, savedAssemblies) {
    const title = catalogName(key, savedModules, savedAssemblies);
    if (!title) return '';
    if (!images.has(key)) {
      const modules = modulesForItem(key, { savedModules, savedAssemblies });
      // Show a lone upper at eye level within its own preview.
      if (modules.length === 1) modules[0].y = 0;
      const canvas = document.createElement('canvas');
      const preview = createView(
        canvas,
        { modules: modules.map(buildModule) },
        {
          photo: true,
          camera: { yaw: -0.52, pitch: 0.37, zoom: 1.06 },
        },
      );
      preview.dispose();
      if (images.size >= 72) images.delete(images.keys().next().value);
      images.set(key, canvas.toDataURL());
    }
    return (
      '<button type="button" class="ds-tile" data-catalog-item="' +
      esc(key) +
      '" aria-label="Add ' +
      esc(title) +
      '"><img src="' +
      images.get(key) +
      '" alt=""><span>' +
      esc(title) +
      '</span><b aria-hidden="true">+</b></button>'
    );
  }
  function results(group, savedModules, savedAssemblies) {
    const needle = search.trim().toLocaleLowerCase();
    const items = Object.entries(catalogGroups).flatMap(([category, builtins]) => {
      const keys = [...builtins];
      if (category === 'My designs')
        keys.push(
          ...savedModules.map((m) => 'custom:' + m.id),
          ...savedAssemblies.map((m) => 'assembly:custom:' + m.id),
        );
      if (!needle) return category === group ? keys : [];
      const aliases = {
        wall: 'upper wall cupboard',
        openUpper: 'upper wall shelf',
        bookcase: 'bookshelf shelving',
        diningChair: 'chairs',
        diningTable: 'tables',
      };
      return keys.filter((key) =>
        [catalogName(key, savedModules, savedAssemblies), category, aliases[key]]
          .join(' ')
          .toLocaleLowerCase()
          .includes(needle),
      );
    });
    const size = 24,
      pages = Math.ceil(items.length / size);
    pageNumber = Math.max(0, Math.min(pageNumber, pages - 1));
    const tiles = items
      .slice(pageNumber * size, (pageNumber + 1) * size)
      .map((key) => tile(key, savedModules, savedAssemblies))
      .join('');
    const pager =
      pages > 1
        ? '<div class="catalog-pages"><button type="button" data-catalog-page="-1" ' +
          (pageNumber ? '' : 'disabled') +
          '>Previous</button><span>Page ' +
          (pageNumber + 1) +
          ' of ' +
          pages +
          '</span><button type="button" data-catalog-page="1" ' +
          (pageNumber + 1 < pages ? '' : 'disabled') +
          '>Next</button></div>'
        : '';
    return (
      (tiles ? '<div class="ds-gallery">' + tiles + '</div>' : '<p>No designs match this search.</p>') + pager
    );
  }
  return {
    reset() {
      search = '';
      pageNumber = 0;
    },
    filter(shell, value, group, savedModules, savedAssemblies) {
      search = value;
      pageNumber = 0;
      shell.querySelector('.catalog-results').innerHTML = results(group, savedModules, savedAssemblies);
      for (const b of shell.querySelectorAll('[data-catalog-group]'))
        b.setAttribute('aria-pressed', String(!search.trim() && b.dataset.catalogGroup === group));
    },
    turn(direction) {
      pageNumber += direction;
    },
    featured() {
      return (
        '<section class="ds-featured"><div class="ds-catalog-heading"><h2>Add to your drawing</h2>' +
        '<button type="button" data-d="Catalog">Browse catalog</button></div><div class="ds-featured-items">' +
        featuredItems.map((key) => tile(key)).join('') +
        '</div></section>'
      );
    },
    page(group, savedModules, savedAssemblies, hasModules) {
      return (
        '<section class="ds-report ds-catalog"><div class="ds-catalog-heading"><h2>Design catalog</h2>' +
        '<button type="button" data-d="saveArrangement" ' +
        (hasModules ? '' : 'disabled') +
        '>Save arrangement</button></div><input type="search" data-catalog-search aria-label="Search all designs" placeholder="Search all designs" value="' +
        esc(search) +
        '">' +
        '<div class="ds-categories" aria-label="Catalog categories">' +
        Object.keys(catalogGroups)
          .map(
            (name) =>
              '<button type="button" data-catalog-group="' +
              esc(name) +
              '" aria-pressed="' +
              (!search.trim() && group === name) +
              '">' +
              esc(name) +
              '</button>',
          )
          .join('') +
        '</div><div class="catalog-results">' +
        results(group, savedModules, savedAssemblies) +
        '</div></section>'
      );
    },
  };
}
