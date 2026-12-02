# Edit a project from an AI client

Export a project JSON file from Cubbie3D and configure your client's local stdio MCP connection with the full paths to the server and that file. The server uses the Node.js runtime that launches it. It opens no network listener. The selected file identifies the design for this session.

```json
{
  "mcpServers": {
    "cubbie3d": {
      "command": "node",
      "args": [
        "/absolute/path/to/cubbie3d/tools/mcp.mjs",
        "--project",
        "/absolute/path/to/wardrobe.json"
      ]
    }
  }
}
```

1. Ask the client to call **read_project** for module IDs, dimensions, cut quantities and current warnings.
2. **describe_actions** returns the supported edit names and their parameter schemas.
3. **preview_edits** accepts an ordered list of actions and returns the resulting project and cutting summary.
4. **apply_edits** writes the updated JSON to the chosen file. Reopen the file in the browser editor to continue from the saved design.

For example, preview adding a drawer bank and regenerating the cut list with these tool arguments.

```json
{
  "actions": [
    {"tool":"add_cabinet","args":{"type":"drawers","width":650}},
    {"tool":"generate_cut_list","args":{}}
  ]
}
```

The adapter uses the same validated command implementation as the browser and CLI. It implements MCP protocol revision 2025-06-18. Its transport tests launch the actual adapter and CLI against a temporary project. [MCP lifecycle](https://modelcontextprotocol.io/specification/2025-06-18/basic/lifecycle) · [MCP stdio transport](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)

## Cabinet edits and shop reports

Use `read_project` to obtain cabinet IDs, generated panel keys in `panelIndex`, and saved preset names. In a sequence of edits, `$last` selects the last cabinet in the project. Interior columns are numbered starting at 1.

| Intent | Actions |
| --- | --- |
| Lay out and fit cabinets | `add_cabinet`, `edit_cabinet`, `move_cabinet`, `align_items`, `copy_cabinet`, `remove_cabinet`, `fit_niche` |
| Add an arrangement | `add_assembly` (built-in layout keys or workspace arrangement IDs) |
| Construct custom furniture | `add_cabinet` with type `custom`, then `add_component`, `edit_component`, `remove_component` |
| Assign measured stock | `apply_material` to a piece, back, or default sheet |
| Edit interiors and finishes | `edit_column`, `edit_panel`, `replace_material`, `set_worktop_cutout` |
| Reuse a design | `save_cabinet_preset`, `add_from_preset` |
| Set the room and continuous surfaces | `set_room`, `add_room_feature`, `edit_room_feature`, `remove_room_feature` |
| Prepare the saw and estimates | `add_part`, `edit_part`, `remove_part`, `set_sheet`, `generate_cut_list`, `set_proposal` |
| Read and export the result | `generate_report` |

For example, create a bookcase, change the second column, and request the bill in a single preview.

```json
{"actions":[
  {"tool":"add_cabinet","args":{"type":"bookcase","sections":2}},
  {"tool":"edit_column","args":{"id":"$last","column":2,"shelves":2,"drawers":2}},
  {"tool":"generate_report","args":{"kind":"bill_of_materials","id":"$last"}}
]}
```

A report uses the project at that step in the action sequence. The browser offers a download for each output. The file CLI and MCP return `reports` with a filename, MIME type, and content for each result. A request containing only reports leaves the file untouched.

Supported outputs include the bill, construction warnings and shelf deflection, cut plan, continuous edge-band assignments, estimate, drilling cards, stone order, elevation SVG and Gola router templates as SVG or DXF. Browser reports can look up workshop stock and costs. A standalone project export contains geometry and commercial project settings. Its stock-dependent results show shortages and missing prices unless the consuming integration supplies workshop records to the JavaScript executor.

Read the schema for accepted values and units. `set_room` accepts common reference heights, continuous-run settings and stock blank lengths. Set `alignCabinets` to propagate height changes. `set_proposal` can edit any of four consecutive pricing options. `save_cabinet_preset` stores a new preset with the project. `generate_cut_list` rebuilds generated rows and keeps manually entered parts.


For a personal budget, request `generate_report` with `"kind":"shopping_list"`. The JSON lists quantities on hand, purchase quantities, available saved prices in USD and unresolved lines. The browser also opens an interactive buying list where you can check local suppliers and record verified quotes.
