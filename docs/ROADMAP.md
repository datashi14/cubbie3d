# Feature tracker

Review open work in the [project index](https://github.com/datashi14/cubbie3d/issues/1). Each section links a development issue to its user-facing subtasks and verification files. Edit `docs/tasks.json` and run `python3 tools/roadmap.py` to update this page.

## [Cut planning and material recovery](https://github.com/datashi14/cubbie3d/issues/2)

- [x] Enter, edit and delete parts with quantities, grain locks and per-edge banding.
- [x] Generate multiple deterministic guillotine candidates with kerf and edge trim. Separate material and thickness.
- [x] Plan from finite sheets and offcuts. Compare yield, placed quantities and internal saw travel.
- [x] Inspect layouts, reserve offcuts, and export CSV and printable cutting sheets.
- [x] Use millimetres or fractional inches across design, sheet setup and manual cutting dimensions. Preserve exact dimensions on unit changes.
- [ ] Benchmark representative shop jobs and compare the heuristic with known optimal layouts.

Verification files include [planner.mjs](../tests/planner.mjs) · [units.mjs](../tests/units.mjs) · [units-browser-check.mjs](../tools/units-browser-check.mjs).

## [Cabinet design and room planning](https://github.com/datashi14/cubbie3d/issues/3)

- [x] Browse kitchen, closet, storage and freestanding furniture presets and save personal designs.
- [x] Draw in a room with doors, windows, niches, columns and shared installation heights.
- [x] Place, rotate, copy, hide, dimension, measure, undo and inspect cabinets and opening fronts.
- [x] Configure interiors, doors, drawers, fillers, legs, backs, joints, worktops, lighting, finishes and handleless profiles.
- [x] Fit wardrobes to measured openings and compare shelf deflection under different supports and loads.
- [x] Join aligned worktops, plinths and pelmets into continuous blanks and carry stone cutouts across cabinet boundaries.
- [x] Start separate projects from L-shaped kitchen, walk-in closet, dining and saved arrangements. Edit each member independently.
- [x] Construct custom pieces from positioned panels with per-panel material or thickness, with undo, previews and generated cut rows.
- [x] Inspect selected component dimensions and shelf deflection from the side, and customize handles with placement and fixing marks.
- [ ] Extend exact hardware and appliance coverage and verify opening sweeps against more real installations.

Verification files include [designer.mjs](../tests/designer.mjs) · [designer-catalog.mjs](../tests/designer-catalog.mjs) · [custom-workflow.mjs](../tests/custom-workflow.mjs) · [catalog-browser-check.mjs](../tools/catalog-browser-check.mjs).

## [Shop drawings and physical validation](https://github.com/datashi14/cubbie3d/issues/4)

- [x] Propagate panel dimensions, grain and banding into the cut planner.
- [x] Produce dimensioned drill cards, grouped parts, groove details, stone orders and scaled router templates.
- [x] Export SVG/DXF notch contours and dimensioned elevations. Generate branded presentation PNGs.
- [x] Print one shop packet with ordered saw passes, shared part IDs, face and edge drilling, modeled glue-contact diagrams and an assembly checklist.
- [ ] Drill test pieces for each supported hardware family and compare with current supplier jigs.
- [ ] Check stone cutouts against supplier radii and installation drawings.
- [ ] Cut full-scale test templates and verify the DXF origin, units and fit on production equipment.

Verification files include [designer.mjs](../tests/designer.mjs) · [shop-browser-check.mjs](../tools/shop-browser-check.mjs) · [shop-packet.mjs](../tests/shop-packet.mjs).

## [Library, stock, costs and proposals](https://github.com/datashi14/cubbie3d/issues/5)

- [x] Create, copy, import, export and restore projects with snapshots and whole-workspace backups.
- [x] Track sheet and offcut inventory, reel lengths and band shortages. Set recovery thresholds.
- [x] Manage supplier articles, pack prices, discounts and low-stock thresholds. Paste CSV or spreadsheet data.
- [x] Cost a project or cabinet by cut area or purchase units. Show missing prices.
- [x] Produce US-dollar proposals with up to four pricing options, terms, tax and deposits. Convert previously entered foreign-currency prices using an explicit rate.
- [x] Apply personal material definitions with nominal size and measured thickness. Move them between devices in workspace backups.
- [x] Print USD offers or download self-contained HTML from the local workshop.
- [ ] Reconcile an actual job estimate against its purchase receipts and material consumption.

Verification files include [ops-model.mjs](../tests/ops-model.mjs) · [ops-currency.mjs](../tests/ops-currency.mjs) · [materials.mjs](../tests/materials.mjs).

## [AI-assisted design](https://github.com/datashi14/cubbie3d/issues/6)

- [x] Expose an allowlisted project-edit schema shared by the browser, model gateway and file CLI.
- [x] Propose cabinet, room, panel, material and cutting-plan edits through a tool-calling endpoint.
- [x] Preview changes, reject invalid requests atomically, apply reviewed edits, and undo in the browser.
- [x] Support built-in quick commands and external AI clients through the stdio MCP adapter.
- [x] Configure individual panels, columns, presets, cutouts and proposal options. Download manufacturing reports from the assistant.
- [x] Insert complete furniture arrangements, choose measured stock, and edit custom panels via AI tools. Interpret fractional inches and explicit units in quick commands.
- [x] Use AI or the local assistant to prepare a material buying list with whole-pack USD costs, local supplier search links and dated quotes.
- [ ] Evaluate free-form prompts on installed local model families and record adherence, latency, and useful model sizes.

Verification files include [assistant.mjs](../tests/assistant.mjs) · [assistant_test.py](../tests/assistant_test.py) · [mcp.mjs](../tests/mcp.mjs) · [advanced-commands.mjs](../tests/advanced-commands.mjs) · [custom-workflow.mjs](../tests/custom-workflow.mjs) · [shopping-list.mjs](../tests/shopping-list.mjs).

## [Personal server, sharing and releases](https://github.com/datashi14/cubbie3d/issues/7)

- [x] Capture object photos in the browser, run local sparse reconstruction, and export a manually scaled STL.
- [x] Trace floor corners from a room reconstruction and export a scaled floor-plan SVG.
- [x] Label furniture and wall openings on a room scan and show approximate sizes in a furnished cutaway and floor plan.
- [ ] Validate phone capture, object dimensions and draft floor plans against physical references.
- [x] Run on loopback with Python, browser-local projects and optional SQLite accounts.
- [x] Save versioned projects and detect concurrent edits. Publish revocable read-only design and proposal snapshots.
- [x] Exercise the desktop and mobile workflows in a real browser with an isolated database.
- [x] Provide setup, licensing, automated checks and reproducible contributor tasks.
- [x] Switch the main interface between English, German, Spanish, Polish, Portuguese and Russian.
- [ ] Complete native GitHub Projects setup using an account with project-write access.
- [ ] Test additional browsers and audit keyboard navigation and language coverage across exports.

Verification files include [object_scan_test.py](../tests/object_scan_test.py) · [server_test.py](../tests/server_test.py) · [board_test.py](../tests/board_test.py) · [browser-check.mjs](../tools/browser-check.mjs) · [i18n.mjs](../tests/i18n.mjs).

## [Local design workflow and shop usability](https://github.com/datashi14/cubbie3d/issues/8)

- [x] Open straight into the drawing. Start named projects and reuse furniture and material definitions without an account.
- [x] Review fit warnings, find missing or obsolete design cuts, and refresh the cut list while retaining manual pieces.
- [x] Search the catalog and personal designs by name. Align several pieces to a fixed reference edge or center in one undoable step.
- [x] Start a kitchen, walk-in closet, bedroom or lounge from a measured rectangular room template. Move objects in a 2D floor plan and review the arrangement in 3D.
- [x] Add and remove shelves and drawers, and preview Slab and Shaker door designs with configurable recess dimensions.
- [ ] Trace connected walls from measured lengths, including L-shaped rooms and alcoves. Anchor openings and check each piece against the resulting room.
- [ ] Choose slab or frame-and-panel fronts. Generate rails, stiles, panels and front elevations from reveal, overlay and profile settings.
- [ ] Measure the narrowest aisle with doors or drawers open, using the owner’s chosen clearance threshold.
- [ ] Print one label per cut piece with orientation and edging, matched to steps in an exploded assembly drawing.
- [ ] Distribute items evenly between fixed end references with a gap preview and one undoable edit.

Verification files include [design-browser-check.mjs](../tools/design-browser-check.mjs) · [custom-workflow.mjs](../tests/custom-workflow.mjs).
