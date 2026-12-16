# Cabinet and furniture designer

Open **3D designer** and pick a pictured design or choose **Browse catalog**. Each tile adds editable furniture to the current drawing. Select an item, edit its measurements and choose **Apply changes**. Use the workspace unit setting for millimetres or fractional inches. Drag on the drawing to orbit, scroll to zoom and Shift-drag to pan. **Move** drags an item across the floor with snapping at cabinet edges and room boundaries. **Send to cut plan** transfers the panels with their grain direction and banded edges.

## Catalog and personal designs

| Group | Designs |
|---|---|
| Kitchen | Single- and double-door bases, drawer banks, wall and open upper cabinets, blind corner bases, an L-shaped base pair, an L-shaped kitchen with uppers, tall pantries, islands and appliance housings |
| Closets & storage | Bookcases, hanging and shelving towers, wardrobes, L- and U-shaped walk-in closets, media consoles, hall cabinets and drawer chests |
| Furniture | Dining and coffee tables, a bench, a dining chair and a table with four chairs |
| My designs | Your saved items, saved arrangements and the custom panel editor |

**Save as preset** stores the selected item with its material choices, dimensions and panel overrides. **Save arrangement** lets you choose the items to keep together. Open **Catalog → My designs** in any local project to add a new copy. An arrangement keeps its relative positions, elevations and rotations. **Undo** removes a newly inserted arrangement in one step. Workspace backups include the personal library.

Under **Items in drawing**, choose **Align items**. Select the reference item, choose an edge or center in room coordinates, and check the items to move. Tab moves between the controls and Space toggles a checkbox. Alignment accounts for each item’s rotation and keeps its elevation. **Undo** restores every moved item together. Check the floor plan and the design checks if moving an item brings two pieces into the same space.

Switching the unit selector keeps the current catalog category, selected item or part, inspector tab and camera. The inspector converts valid measurements you are still editing. **Apply changes** saves the edits to the item.

An L-shaped base pair has two rectangular carcasses. The blind corner unit has a fixed front blank beside the hinged access door. Choose the single-door hinge side to mirror the blank. A rotated return cabinet meets the first worktop at a straight seam. Changing either member’s depth, overhang or blind width can change that fit. Check clearances in the floor plan, then adjust the return’s position.

Table, chair and bench frames use four posts laminated from eight rectangular strips, four aprons and a sheet-stock top or seat. On the chair, the rear posts continue above the seat and carry a backrest. A cleat on the rear apron supports the straight back edge of the seat. Leg inset, stock thickness, apron height and chair seat height change the fabrication parts and the drawing together. The cut list covers the wood blanks. Choose joinery, fixings and material suitable for the intended loads before building.

## Implementation checklist

| Task | Delivered behavior | Verification |
|---|---|---|
| Parametric cabinet and furniture generator | Kitchen, storage, frame furniture and user-defined panel designs. Dimensions, board thickness, grain, material and per-edge bands feed the drawing and cut list. | The catalog suite checks corner access, closet orientation, framed seats, real panel sizes and reuse of saved arrangements. |
| Room and arrangement | Rectangular room with editable levels, four walls and located doors, windows, columns and niches. Floor-plan view, cabinet snapping, exact placement, rotation, copy, multi-item alignment, undo and redo. Optional shared levels align the run. | Rotated footprints, room envelope and column conflicts have automated checks. |
| Cabinet construction | Back panels with overlay or groove, joint bores for screw or cam construction, partitions, feet, plinth, top boxes, fillers, end panels, lights and pelmets. Fitted niches derive scribe blanks from four measurements. | Model tests cover distinct edge pilots, face bores, quantities and panel offsets. |
| Fronts and interiors | Overlay or inset doors, drawer banks, hanging rails, pull-outs, configurable columns, adjustable shelves, hardware and front opening previews. Catalogues include generic wooden boxes, Emuca Vertex H83–H242, Vertex Push H93–H178, Simplex H88 and H159, and Blum MERIVOBOX K. | Unit checks cover the selected metal drawer kit bottom and back deductions. |
| Materials and finishes | Select carcass, back, front and kit boards. Set colors, RAL and sheen. Replace a material across the project or override a panel's board, edge tape, offsets and grain. | Manufacturing records and pricing receive front paint metadata. |
| Structural estimates | Two-direction beam grillage with bending and torsion. Select load, elastic modulus, pins or full end support, optional rear or centre support, effective stiffness for lamination and a long-term deflection multiplier. | A test changes load, support, lamination and creep independently and compares deflections. |
| Interactive review | Orbit, zoom, pan, preset views, labels, board colors, shelf-sag colors, layer visibility, open fronts, section view and two-corner measurement. Select a panel in the scene to inspect its record. | Drawing projection and footprint conventions are exercised by the model tests. |
| Documents for the shop | Drilling cards for the project or selection. Group repeats, filter edge-only or unmachined parts, and set the document headings' language. SVG and DXF R12 router templates provide full-scale notch contours. Stone sheets locate rectangular cutouts from a rear-left datum. | Tests check mirrored part separation, valid template contours, escaping, unit scales and delegation of stone to the slab supplier. |
| Business and presentation | Bill of materials with board areas, band lengths, hardware counts and purchased items. Save personal presets, annotated elevation SVG or PNG, and a presentation PNG at 2,800 pixels on its long side. The image can include the workshop logo, name and contact information from pricing terms. | Material tests validate BOM and cut list inputs. Export controls use the current model and project state. |

## Dimensions and production assumptions

Panel broad faces use local rectangular coordinates with the origin at the illustrated corner. Horizontal boards use cabinet width and depth. Vertical sides use depth and height. Fronts and backs use width and height. Edge bores record distance across the edge thickness followed by distance along the edge. The part inspection view retains these coordinates when the cut optimizer turns a panel to align its grain. Manual offsets change the panel envelope and trigger a machining review.

The drawer kit calculations apply to the selected series and height. Wooden drawer box runners use a configurable generic cabinet model. Branded metal drawer kits use 16 mm bottom and back boards and defer model-specific fixing patterns to the purchased kit jig. Generic hinge-plate, screw, cam and fixing locations should be checked against the exact fitting. An appliance preset represents an envelope and a user-adjustable rectangular opening. Final stone and appliance machining requires the supplier template including radii.

Manufacturer references for the implemented cut deductions are the [Emuca drawer catalogue, p. 19](https://resources.emuca.com/hubfs/01-CATALOGO-EMUCA-DRAWERS-IT-EN-web-1.pdf#page=19), the [Emuca Simplex board and runner diagram, p. 117](https://resources.emuca.com/hubfs/01-CATALOGO-EMUCA-DRAWERS-IT-EN-web-1.pdf#page=117), and the [Blum MERIVOBOX K planning sheet](https://publications.blum.com/2026/catalogue/en/261/).

Room setup can join adjacent worktops, plinths and pelmets into fabrication runs. Enter the available blank length for laminate, stone, plinths and pelmets. Matching visible profiles join when their positions, materials and sections align. The generator picks a cabinet boundary for each seam within the blank length and shifts the cutout coordinates to the new blank origin. Separate finishes, hood openings, gaps, different levels, sharp turns and columns break a run. A cutout wider than a stock blank triggers a warning and stays intact for the fabricator to resolve. Turn off continuous runs to produce separate cabinet blanks. Local project snapshots preserve these settings. A measured niche supplies rectangular scribe blanks for final fitting on site. Room openings are planning references. Column conflict checks use the specified rectangular projection. Opening-clearance checks sample front positions, so complex collisions still need a physical clearance check.

The shelf model assumes uniform loading on a rectangular panel with user-selected modulus, support and creep conditions. A six-by-four regular grid produces a comparative estimate. Density defaults to 650 kg/m³. A centre or rear support in the simulation records a support assumption. Model its actual structure in the cabinet and review serviceability for the selected material and hardware.

Presentation images and elevations are generated on the user's device. Drill and stone sheets open a print window with a **Print / Save PDF** control. Document headings support six languages. Generated operation descriptions currently use English.

## Automated acceptance

From the project directory, run:

```sh
node tests/designer.mjs
node tests/designer-catalog.mjs
```

The suite uses Node's test runner with no external packages. The continuous-run cases are dated 2026-12-02 and cover stock length limits, supported seam placement, rotated runs, multiple cutout datums, hood and column breaks, finished-material changes and an infeasible blank. The optional [real-browser checks](browser-check.md) render the drill and stone PDFs and inspect the router, elevation and presentation downloads. Run the repository's full check for project, optimizer, persistence and export integration.

## Make a piece from panels

Choose **Catalog → My designs → Custom furniture**. Enter the piece dimensions and default stock in the inspector. The starting top is editable. Add a horizontal, side, or front panel and enter its face length, face width and position from the piece's left, floor and back. Each panel can inherit the piece's stock or specify a material and thickness. Changing the piece dimensions changes its design envelope. Panels retain their individually entered sizes and positions. **Before cutting** identifies panels outside that envelope. **Save as preset** makes the piece available for another project.

## Tall pantry with pull-out drawers

Choose **New project → Tall pantry with pull-out drawers** or add it from the kitchen catalog. The starting carcass is 24 × 84 × 23 in with six adjustable drawers, 3/4 in case stock and a 4 in toe kick. **Open fronts** shows the drawers extended by the modeled runner length. The cut plan includes the drawer boxes and separate fronts. Check the runner manufacturer's actual travel, mounting pattern and load rating, and anchor the tall cabinet to the wall.

The assistant accepts `Build a tall kitchen cabinet with 5 pull-out drawers 24 x 84 x 23 in`.

## Tall pantry with door racks

Choose **New project → Tall pantry with door racks**. The photo-inspired starting design is a 36 × 84 × 24 in carcass, two full-height Shaker-style doors, four upper shelves, four racks per door and three concealed lower pull-outs. **Open fronts** reveals the shelves and racks. **Extend pantry drawers** also slides out the trays. The inspector lets you change the front style, drawer count, lower zone height, and the number and depth of door racks.

The cut list includes door blanks, rack parts, drawer boxes and mounting-panel plies. The Shaker preview shows a recessed face and the drilling document records the style. Choose the door construction and verify machining with your supplier. Confirm wall anchorage, loaded-door hinge capacity, 105° opening, and slide clearance with the selected fittings.

Open **Properties → Individual storage dimensions** to set each shelf's elevation and depth, each door rack's elevation and depth, and each lower drawer's elevation and front height. Elevations measure from the bottom of the cabinet, including the toe-kick height. Blank dimensions follow automatic spacing. The 3D view responds while you edit. **Apply changes** saves the dimensions, and **Before cutting** can then refresh the cut list.


## Plan a whole room

**New project** offers Kitchen room, Walk-in closet room, Bedroom and Lounge room. Each starts with example dimensions, openings and a furniture arrangement. Set your measured room dimensions in the new project form or use **Room setup** later. Turn on **Room** to frame the 3D view around the room. In **Floor plan**, drag a piece or focus it and use the arrow keys. **Apply layout** saves the moves together so you can undo them in one step.

A bed, sofa or armchair in **Catalog → Room furniture** is a movable reference object and does not add cut-list or hardware rows. Cabinets, wardrobes and tables generate shop parts as usual. Room templates use rectangular envelopes.

## Add shelves, drawers and door styles

Select **Edit shelves and drawers** above the drawing or shop documents. Use **+** or **−** next to either count. The panel shows upper shelves and any fixed shelf above the drawers separately. Use **Save shelf and drawer changes** to commit the live preview. The counts apply per column. Use **Configure a column** for a different count in one column. **Drawers behind doors** puts pull-outs inside a cabinet with hinged doors. Use **Extend interior drawers** to see the installed trays.

**Door design** switches between Slab and Shaker. Enter the Shaker border width and recess depth to preview the face and include the dimensions in the shop notes. The cut list specifies a door blank for each leaf. Plan the recess machining or order the finished doors separately.

## Install doors later

Choose **Open pull-out base · doors later** to start with two exposed trays and mounting panels set back for future hinged doors. **Doors and drawers → Leave doors off for now** also works on the tall pantry. Keep the planned leaf count and use **Drawers behind doors** on other cabinets to place the trays inside the future fronts. Clear **Leave doors off for now** to preview the fitted doors, then apply the change and refresh the cut list only when you want to include doors in the job. While deferred, the list excludes the door blanks, hinges, and pantry door racks. Select hinges whose open position clears the slide path for the applicable overlay and fillers.

## Switch tall pantry layouts

In **Edit shelves and drawers → Pantry layout**, choose **Upper shelves + lower pull-outs**, **Open upper bay + lower pull-outs**, or **Full-height pull-outs**. The first two use the measured lower drawer zone. Full-height pull-outs spread the drawer count through the cabinet height and use their own individual drawer elevations. Upper shelf measurements stay saved for the next time you select the split layout. The **Tall pantry · half shelves, half pull-outs** and **Tall pantry · full-height pull-outs** presets start with the doors deferred.

## Start from a shop packet

Open **Shop packet** from the cut planner, **Before cutting**, or the top of the designer. Print the parts schedule, numbered saw passes, face and edge drilling cards, glue contact diagrams, and assembly checklist as one packet. Use the same part IDs from cutting through assembly. Update the cut list when the drawing changes. The update keeps manual parts, grain locks, edge bands, and shop notes. **Print plan**, CSV, and **Shop packet** use that reviewed list. Change dimensions for a modeled part in the designer so its drilling coordinates match. Review any parts that the optimizer could not place and confirm purchased hardware hole patterns on scrap.

Choose **Side** for an orthographic side view. Click a component in the drawing or choose it in **Parts** to see its width, height and depth. A selected shelf includes a deflection map, modeled support reactions and an exaggerated side profile. **Shelf sag** colors the shelf surfaces in 3D. Choose a bar, knob, cup, edge pull, push-to-open latch or Gola profile in **Doors and drawers**. Adjust applicable placement dimensions and use the selected edge pull's fitting template. Gola and edge pulls have top or bottom positions.
