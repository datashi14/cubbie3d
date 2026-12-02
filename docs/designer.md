# Cabinet designer and shop documents

Open **3D designer**, add a cabinet, edit its dimensions and select **Apply changes**. Drag on the drawing to orbit. Scroll to zoom and Shift-drag to pan. **Move** lets you drag a cabinet across the floor with snapping at nearby cabinet edges and room boundaries. Use the position fields for exact millimetres. **Send to cut plan** transfers the panels using their sheet-grain orientation and preserves their individual edge selections.

## Implementation checklist

| Task | Delivered behavior | Verification |
|---|---|---|
| Parametric cabinet generator | Sixteen presets across kitchen, storage, appliance and island families. Cabinet size, board thickness, adjustable grain, material and per-edge bands feed the drawing and cut list. | All presets produce finite panels and matching solids. Vertical panel grain and asymmetric edge-band rotation have a regression test. |
| Room and arrangement | Rectangular room with editable levels, four walls and located doors, windows, columns and niches. Floor-plan view, cabinet snapping, exact placement, rotation, copy, undo and redo. Optional shared levels align the run. | Rotated footprints, room envelope and column conflicts have automated checks. |
| Cabinet construction | Back panels with overlay or groove, joint bores for screw or cam construction, partitions, feet, plinth, top boxes, fillers, end panels, lights and pelmets. Fitted niches derive scribe blanks from four measurements. | Model tests cover distinct edge pilots, face bores, quantities and panel offsets. |
| Fronts and interiors | Overlay or inset doors, drawer banks, hanging rails, pull-outs, configurable columns, adjustable shelves, hardware and front opening previews. Catalogues include generic wooden boxes, Emuca Vertex H83–H242, Vertex Push H93–H178, Simplex H88 and H159, and Blum MERIVOBOX K. | Unit checks cover the selected metal drawer kit bottom and back deductions. |
| Materials and finishes | Select carcass, back, front and kit boards. Set colors, RAL and sheen. Replace a material across the project or override a panel's board, edge tape, offsets and grain. | Manufacturing records and pricing receive front paint metadata. |
| Structural estimates | Two-direction beam grillage with bending and torsion. Select load, elastic modulus, pins or full end support, optional rear or centre support, effective stiffness for lamination and a long-term deflection multiplier. | A test changes load, support, lamination and creep independently and compares deflections. |
| Interactive review | Orbit, zoom, pan, preset views, labels, board colors, shelf-sag colors, layer visibility, open fronts, section view and two-corner measurement. Select a panel in the scene to inspect its record. | Drawing projection and footprint conventions are exercised by the model tests. |
| Documents for the shop | Drilling cards for the project or selection. Group repeats, filter edge-only or unmachined parts, and set the document headings' language. SVG and DXF R12 router templates provide full-scale notch contours. Stone sheets locate rectangular cutouts from a rear-left datum. | Tests check mirrored part separation, valid template contours, escaping, unit scales and delegation of stone to the slab supplier. |
| Business and presentation | Bill of materials with board areas, band lengths, hardware counts and purchased items. Save personal presets, annotated elevation SVG or PNG, and a presentation PNG at 2,800 pixels on its long side. The image can include the workshop logo, name and contact information from pricing terms. | Material tests validate BOM and cut list inputs. Export controls use the current model and project state. |
| Shared customer viewer | A read-only drawing with orbit, zoom, measurement, front opening and size labels. | The server share snapshot supplies the same model fields consumed by the local viewer. |

## Dimensions and production assumptions

Panel broad faces use local rectangular coordinates with the origin at the illustrated corner. Horizontal boards use cabinet width and depth. Vertical sides use depth and height. Fronts and backs use width and height. Edge bores record distance across the edge thickness followed by distance along the edge. The part inspection view retains these coordinates when the cut optimizer turns a panel to align its grain. Manual offsets change the panel envelope and trigger a machining review.

The drawer kit calculations apply to the selected series and height. Wooden drawer box runners use a configurable generic cabinet model. Branded metal drawer kits use 16 mm bottom and back boards and defer model-specific fixing patterns to the purchased kit jig. Generic hinge-plate, screw, cam and fixing locations should be checked against the exact fitting. An appliance preset represents an envelope and a user-adjustable rectangular opening. Final stone and appliance machining requires the supplier template including radii.

Manufacturer references for the implemented cut deductions are the [Emuca drawer catalogue, p. 19](https://resources.emuca.com/hubfs/01-CATALOGO-EMUCA-DRAWERS-IT-EN-web-1.pdf#page=19), the [Emuca Simplex board and runner diagram, p. 117](https://resources.emuca.com/hubfs/01-CATALOGO-EMUCA-DRAWERS-IT-EN-web-1.pdf#page=117), and the [Blum MERIVOBOX K planning sheet](https://publications.blum.com/2026/catalogue/en/261/).

Room setup can join adjacent worktops, plinths and pelmets into fabrication runs. Enter the available blank length for laminate, stone, plinths and pelmets. Matching visible profiles join when their positions, materials and sections align. The generator picks a cabinet boundary for each seam within the blank length and shifts the cutout coordinates to the new blank origin. Separate finishes, hood openings, gaps, different levels, sharp turns and columns break a run. A cutout wider than a stock blank triggers a warning and stays intact for the fabricator to resolve. Turn off continuous runs to produce separate cabinet blanks. Project snapshots carry these settings into the customer view. A measured niche supplies rectangular scribe blanks for final fitting on site. Room openings are planning references. Column conflict checks use the specified rectangular projection. Opening-clearance checks sample front positions, so complex collisions still need a physical clearance check.

The shelf model assumes uniform loading on a rectangular panel with user-selected modulus, support and creep conditions. A six-by-four regular grid produces a comparative estimate. Density defaults to 650 kg/m³. A centre or rear support in the simulation records a support assumption. Model its actual structure in the cabinet and review serviceability for the selected material and hardware.

Presentation images and elevations are generated on the user's device. Drill and stone sheets open a print window with a **Print / Save PDF** control. Document headings support six languages. Generated operation descriptions currently use English.

## Automated acceptance

From the project directory, run:

```sh
node tests/designer.mjs
```

The suite uses Node's test runner with no external packages. The continuous-run cases are dated 2026-12-02 and cover stock length limits, supported seam placement, rotated runs, multiple cutout datums, hood and column breaks, finished-material changes and an infeasible blank. The optional [real-browser checks](browser-check.md) render the drill and stone PDFs and inspect the router, elevation and presentation downloads. Run the repository's full check for project, optimizer, persistence and export integration.
