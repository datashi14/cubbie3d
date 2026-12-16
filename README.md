# Cubbie3D

Cubbie3D is a personal cabinet workshop that runs in your browser. Start with a cabinet design or a list of rectangular parts, plan cuts from your sheet stock, and generate drawings for the shop. Design tools, material costing, proposal exports and AI integration are included under the MIT license.

## Start the studio

Requires Python 3.10 or newer. The server and browser app use the standard library and native browser APIs.

```sh
git clone https://github.com/datashi14/cubbie3d.git
cd cubbie3d
python3 server/app.py
```

Open **http://127.0.0.1:8787**. The studio opens on an editable L-shaped kitchen. **New project** starts a separate blank drawing, a cabinet, a kitchen, walk-in closet, bedroom, lounge room, or one of your saved designs. Working projects autosave in this browser without a login. **Projects → Back up workspace** downloads your projects, stock, personal designs and materials together.

## Scan an object or room

Open **ObjectScan** in the sidebar to collect phone photos, reconstruct a mesh with local COLMAP, and export STL after applying a measured scale. Choose **Room floor plan** to trace visible floor corners, mark furniture and openings, and view an approximate furnished room in 3D or download its floor plan as SVG. See [ObjectScan setup and limitations](docs/object-scan.md).

## Build your first cabinet

1. Open **Cabinet designer → Browse catalog**. Add kitchen bases or uppers, a walk-in closet, bookcase, table, chair, or a complete arrangement. **My designs → Custom furniture** lets you build a piece from individual panels. Switch the toolbar to inches to enter dimensions such as `24 3/4` or `3/4`.
2. In **Material library**, pick or create a stock definition with its actual thickness and apply it to your drawing. Open **Before cutting** to inspect fit warnings and bring design-derived cuts up to date while retaining manual parts.
3. In **Cut planner**, set stock dimensions, kerf, trim and offcut priority. Select a leftover to reserve it. **Print plan** opens printable maps and the part schedule.
4. Open the designer's shop documents for drilling, stone, templates and elevations. Use **Material stock** and **Costs & proposals** to price boards, edging and hardware in US dollars (USD), then print a PDF or download a standalone offer.

## Connect an AI assistant

**AI assistant** supports built-in commands such as `Build an L-shaped kitchen`, `Add 3 shelves 24 3/4 × 12 in` and `Generate cut list`. For free-form requests, run a tool-calling model locally, set its installed model name, and start the studio in that environment.

```sh
export CUBBIE_AI_MODEL='your-installed-tool-capable-model'
export CUBBIE_AI_BASE_URL='http://127.0.0.1:11434/v1'
python3 server/app.py
```

The server sends the requested project context and editing tools to the configured model. The UI previews proposed edits and applies them on approval. A hosted model endpoint can be configured with a server-side `CUBBIE_AI_KEY`. External AI clients can work on an exported project using the included stdio MCP server. The project contains the integration and quick commands. Model weights are supplied by the operator. [Local Ollama endpoints](https://docs.ollama.com/api/openai-compatibility) · [MCP integration](docs/mcp.md)

## Development and tracking

Start with the [product review checklist on GitHub](https://github.com/datashi14/cubbie3d/issues/12) or use the [repository checklist](docs/ROADMAP.md#product-review-checklist). The [December 2026 review PDF](docs/reviews/2026-12-15-product-review.pdf) includes reproducible examples and a mobile design concept. R01–R05 cover matching shop outputs, protecting edits, restoring part controls and keeping backups available.

The [feature tracker](docs/ROADMAP.md) breaks the build into subtasks, links implementation issues, and identifies work that needs shop or model validation. The [GitHub issue index](https://github.com/datashi14/cubbie3d/issues/1) tracks those areas. A [board setup helper](docs/github-board.md) populates a native GitHub Project using a project-authorized login.

```sh
python3 check.py
```

Run the checks with Python 3.10+ and Node.js 20+. They cover packing constraints, cabinet geometry, fabrication exports, costs, persistence, shared snapshots, tool proposals, MCP and tracker consistency. The [optional browser suite](docs/browser-check.md) runs the main workflows in an isolated Chromium session.

| Area | Source and documentation |
| --- | --- |
| Browser studio and cut planner | [App entry](public/app.js) · [Packing engine](public/optimizer.js) |
| Cabinet model, 3D editing and output | [Design and fabrication guide](docs/designer.md) |
| Inventory and selling prices | [Operations guide](docs/operations.md) |
| Personal stock and fractional input | [Material recipes](docs/materials.md) · [Measurements and exports](docs/units.md) |
| Interface translations | [Language coverage](docs/languages.md) |
| Adding and testing changes | [Contribution guide](CONTRIBUTING.md) |

The packing engine searches several valid guillotine layouts. Its cut length measures internal separation cuts and excludes perimeter trimming. Dimensions and hole positions depend on the selected construction assumptions. Review the fabrication guide for the supported hardware, datums, and physical checks before machining. [Fabrication assumptions](docs/designer.md)
