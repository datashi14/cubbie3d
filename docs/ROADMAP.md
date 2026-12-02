# Feature tracker

Review open work in the [project index](https://github.com/datashi14/cubbie3d/issues/1). Each section links a development issue to its user-facing subtasks and verification files. Edit `docs/tasks.json` and run `python3 tools/roadmap.py` to update this page.

## [Cut planning and material recovery](https://github.com/datashi14/cubbie3d/issues/2)

- [x] Enter, edit and delete parts with quantities, grain locks and per-edge banding.
- [x] Generate multiple deterministic guillotine candidates with kerf and edge trim. Separate material and thickness.
- [x] Plan from finite sheets and offcuts. Compare yield, placed quantities and internal saw travel.
- [x] Inspect layouts, reserve offcuts, and export CSV and printable cutting sheets.
- [ ] Benchmark representative shop jobs and compare the heuristic with known optimal layouts.

Verification files include [planner.mjs](../tests/planner.mjs).

## [Cabinet design and room planning](https://github.com/datashi14/cubbie3d/issues/3)

- [x] Build kitchens and storage from 16 presets and user-saved presets.
- [x] Draw in a room with doors, windows, niches, columns and shared installation heights.
- [x] Place, rotate, copy, hide, dimension, measure, undo and inspect cabinets and opening fronts.
- [x] Configure interiors, doors, drawers, fillers, legs, backs, joints, worktops, lighting, finishes and handleless profiles.
- [x] Fit wardrobes to measured openings and compare shelf deflection under different supports and loads.
- [x] Join aligned worktops, plinths and pelmets into continuous blanks and carry stone cutouts across cabinet boundaries.
- [ ] Extend exact hardware and appliance coverage and verify opening sweeps against more real installations.

Verification files include [designer.mjs](../tests/designer.mjs).

## [Shop drawings and physical validation](https://github.com/datashi14/cubbie3d/issues/4)

- [x] Propagate panel dimensions, grain and banding into the cut planner.
- [x] Produce dimensioned drill cards, grouped parts, groove details, stone orders and scaled router templates.
- [x] Export SVG/DXF notch contours and dimensioned elevations. Generate branded presentation PNGs.
- [ ] Drill test pieces for each supported hardware family and compare with current supplier jigs.
- [ ] Check stone cutouts against supplier radii and installation drawings.
- [ ] Cut full-scale test templates and verify the DXF origin, units and fit on production equipment.

Verification files include [designer.mjs](../tests/designer.mjs) · [shop-browser-check.mjs](../tools/shop-browser-check.mjs).

## [Library, stock, costs and proposals](https://github.com/datashi14/cubbie3d/issues/5)

- [x] Create, copy, import, export and restore projects with snapshots and whole-workspace backups.
- [x] Track sheet and offcut inventory, reel lengths and band shortages. Set recovery thresholds.
- [x] Manage supplier articles, pack prices, discounts and low-stock thresholds. Paste CSV or spreadsheet data.
- [x] Cost a project or cabinet by cut area or purchase units. Show missing prices.
- [x] Produce and revoke branded US-dollar proposals with up to four pricing options, terms, tax and deposits. Convert previously entered foreign-currency prices using an explicit rate.
- [ ] Reconcile an actual job estimate against its purchase receipts and material consumption.

Verification files include [ops-model.mjs](../tests/ops-model.mjs) · [ops-currency.mjs](../tests/ops-currency.mjs).

## [AI-assisted design](https://github.com/datashi14/cubbie3d/issues/6)

- [x] Expose an allowlisted project-edit schema shared by the browser, model gateway and file CLI.
- [x] Propose cabinet, room, panel, material and cutting-plan edits through a tool-calling endpoint.
- [x] Preview changes, reject invalid requests atomically, apply reviewed edits, and undo in the browser.
- [x] Support built-in quick commands and external AI clients through the stdio MCP adapter.
- [x] Configure individual panels, columns, presets, cutouts and proposal options. Download manufacturing reports from the assistant.
- [ ] Evaluate free-form prompts on installed local model families and record adherence, latency, and useful model sizes.

Verification files include [assistant.mjs](../tests/assistant.mjs) · [assistant_test.py](../tests/assistant_test.py) · [mcp.mjs](../tests/mcp.mjs) · [advanced-commands.mjs](../tests/advanced-commands.mjs).

## [Personal server, sharing and releases](https://github.com/datashi14/cubbie3d/issues/7)

- [x] Run on loopback with Python, browser-local projects and optional SQLite accounts.
- [x] Save versioned projects and detect concurrent edits. Publish revocable read-only design and proposal snapshots.
- [x] Exercise the desktop and mobile workflows in a real browser with an isolated database.
- [x] Provide setup, licensing, automated checks and reproducible contributor tasks.
- [x] Switch the main interface between English, German, Spanish, Polish, Portuguese and Russian.
- [ ] Complete native GitHub Projects setup using an account with project-write access.
- [ ] Test additional browsers and audit keyboard navigation and language coverage across exports.

Verification files include [server_test.py](../tests/server_test.py) · [board_test.py](../tests/board_test.py) · [browser-check.mjs](../tools/browser-check.mjs) · [i18n.mjs](../tests/i18n.mjs).
