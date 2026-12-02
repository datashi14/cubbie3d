# Workshop measurements

Choose **mm** or **in** in the studio toolbar. The browser remembers your choice across projects. You can switch a metric project to inches at any time. Saved projects, cut parts, stock and material recipes retain their original millimetre dimensions.

| What you enter | Selected unit | Length in the project |
| --- | --- | --- |
| `3/4` or `¾` | in | 19.05 mm |
| `24 3/4` or `24-3/4` | in | 628.65 mm |
| `0.125` | in | 3.175 mm |
| `18 mm` | either | 18 mm |
| `3/4 in` or `3/4"` | either | 19.05 mm |

Unsuffixed lengths use the selected unit. Common inch fractions through 1/64 display as reduced fractions. Other lengths display as decimal inches with up to five places. Reopening and saving a field with its displayed value untouched preserves the full stored dimension.

- **Designer** uses your choice for cabinet and furniture dimensions, room setup, position, opening and niche measurements, panel adjustments, the 3D dimension and measurement tools, and the bill of materials. The move tool snaps to 1/8 in in inch mode and 5 mm in metric mode.
- **Cut planner** uses your choice for sheet size, saw kerf, trim, cut parts, layout diagrams and the printed plan. Cut length and edge band totals use feet in inch mode and metres in metric mode.
- **Materials and stock** use your choice for sheet sizes, board thickness, inventory, retained offcut thresholds and edge-band allocation.
- **Exports** keep JSON and machine geometry in millimetres. Drilling cards, stone orders and elevation annotations show the selected unit. Hardware designations and operation notes that specify millimetres keep their labels. Full-size router templates use millimetres in SVG and DXF. Choose millimetres as the import unit for the R12 DXF. The parts CSV always contains millimetre dimensions and adds inch columns when you choose inches. Costing keeps its stated rate basis, such as USD per square metre of board or per metre of edge band.

To use three-quarter-inch stock with a metric cabinet, enter `3/4 in` in the stock thickness field. A nominal 18 mm board and a 3/4 in board have different actual thicknesses. Enter the measured thickness when sizing joinery.
