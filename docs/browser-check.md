# Browser acceptance check

The optional browser suite exercises the application through its regular controls with a fresh browser context, an ephemeral loopback port, and a temporary SQLite database. It checks parts and persistence, cabinet creation and inspection, stock and offcuts, supplier import, proposal variants and design images, project revisions, downloads, assistant edits and read-only drilling exports, interface language switching, editable furniture arrangements, custom panel construction and cut-list refresh, fractional-inch input and unit switching, material recipes, standalone USD offers, and mobile navigation.

The manufacturing fixture joins a sink base and hob cabinet, checks both cutout datums on a single stone-order PDF and checks the drilling document’s rendered PDF pages. It downloads and inspects full-scale router SVG and DXF R12, annotated elevation SVG and PNG, and the branded 2,800 × 2,100 presentation PNG.

From the project directory with Node, Python 3, and npm installed:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tools/browser-check.mjs
```

Set `CUBBIE_BROWSER` to use an existing Chromium executable. `PYTHON` selects a Python interpreter. The application itself uses neither Playwright nor npm packages at runtime.
