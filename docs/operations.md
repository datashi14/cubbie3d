# Workshop stock, estimates and project records

## Project library

Use **Projects** to start a named job, search by name, filter by material, or open its cutting plan or cabinet design. **Manage** supports renaming, duplication, JSON export, deletion, and a rolling history of ten manually saved revisions. Restoring a revision creates a separate project. Each JSON project import receives a fresh ID.

**Back up workspace** downloads projects, stock, supplier prices, offer settings, cabinet presets, saved arrangements, material definitions, and local revisions. **Restore backup** validates the file and asks before replacing those browser records. Download the backup before clearing site storage or moving to a different browser.

## Stock and edging

1. In **Material stock**, add a sheet, offcut or edge band. The toolbar selects millimetres or fractional inches. A band uses its width, thickness, and the length of one reel. Quantity counts identical pieces. Enter a unit price to use the item in estimates.
2. Give the material the same name used on its parts. The optimizer can select sheets and offcuts by material. Include the thickness in material names when stocking the same decor in multiple thicknesses.
3. Open **Edge bands** to view the active cut list’s band allocation. The allocator sorts edges by descending length, adds 10 mm at each end, then selects the shortest compatible piece with room. Each edge occupies one continuous piece. Missing lengths appear next to the affected parts.
4. **Recover offcuts** saves qualifying rectangles from the current plan. The defaults accept a 150 × 400 mm piece or a 100 × 1,500 mm strip in either orientation. **Edit rules** adjusts the four thresholds. Repeating recovery on the same sheet layout skips previously saved leftovers.

Inventory quantities are entered by the operator. The estimator and band planner do not book consumption when previewing a job. Update the stock rows after cutting.

## Cut from existing offcuts

Save previously cut pieces under **Material stock → Add stock → Offcut**, with their measured dimensions, material and thickness. The cut planner reuses matching saved offcuts by default and fills any remaining demand with new sheets. Use **Limit to my stock** to restrict the plan to inventory. The material table and printout separate new sheets, full sheets in stock, and reused offcuts. Hatched space is leftover material within the current layout. The planner considers those rectangles while nesting, and recovered pieces become stock for later jobs.

## Estimates and supplier prices

Open **Costing & offers → Job estimate**. **Design and manual parts** includes designed panels, fittings, purchased items, and entries added to the cut list. Choose **Cabinet design** or **Cut list** for a narrower estimate. In either design mode, choose a single cabinet to inspect its bill. Area pricing uses the price of the first matching priced material in stock divided by its sheet area. The waste allowance increases board area. Edging uses the reel price per metre. Hardware uses the required pieces times the supplier’s per-piece price after discount. The material buying list applies stock on hand before rounding a hardware shortage to packs. Purchased parts and paint can be priced through the supplier catalogue. Blank prices remain visible. A subtotal covers the priced items.

The supplier catalogue accepts manual entry, comma-separated values, semicolon-separated values, or cells pasted from a spreadsheet. Required headings are `sku`, `name`, `pack_qty` and `pack_price`. Additional headings are `supplier`, `discount`, `on_hand` and `minimum`. Existing article codes are updated on import. Review highlighted low stock in the catalogue.

```csv
sku,name,pack_qty,pack_price,supplier,discount,on_hand,minimum
PL-CLIP,Plinth clip,100,24.00,Sample supplier,10,50,10
```

## US dollar pricing

Enter stock prices, supplier pack prices, fixed discounts and additional charges in US dollars (USD). Estimates and new customer proposals use USD in every proposal language. The chosen language controls the placement of the dollar symbol and decimal separators.

Opening **Material stock** or **Costs & proposals** converts an empty legacy workspace to USD automatically. When it contains prices in another currency, select **Convert prices** and enter the number of US dollars per unit of the original currency using your chosen rate. This updates purchase prices, fixed discounts and extra charges in the workspace's projects and saved revisions. Percentages, quantities and measurements retain their values. An older standalone project with fixed amounts and no recorded currency asks for the same explicit rate. Previously issued snapshots retain their original totals. Download or print a new offer after conversion.

## Customer offers

Set the workshop name, logo, address, default markup, fitting, tax, deposit, validity, and terms under **Workshop settings**. New options inherit the current pricing defaults. Set the customer and issue date in **Customer offer**. Add up to four options with their own markup, labor, tax, discount, and additional charges.

Choose cut area and edge length, or whole sheets and reels. Whole-sheet pricing uses the same part orientation and nesting rules as the cut planner. Set a price for each sheet size used by the optimizer. A whole-reel estimate rounds the required edge length up to whole reels. The stock allocation view handles individual edge fit and trim. Choose a summary, trade breakdown, itemized lines, or grouping by cabinet. Grouping a whole-sheet estimate by cabinet keeps the sheet and reel quantities for the whole job on a shared line.

A cabinet design contributes a rendered image to the proposal and PDF. The preview shows the selling price, discounts, tax, deposit, and balance. **Print / PDF** opens the browser print dialog. Proposal headings support English, German, Spanish, Portuguese, Polish and Russian. Customer text, article names, cabinet names and notes retain their entered language.

Use **Download offer** to save a standalone HTML document with the job's options, prices and available design images. **Print / PDF** opens the print layout. Both work in the local studio.

## Implementation checklist

| Subtask | User-facing result | Verification |
| --- | --- | --- |
| Local library, exports and restoration | Independent copies, revisions, portable backup | Backup round-trip and invalid-import tests |
| Sheet and leftover tracking | Material/size stock and offcut rules | Rotation, threshold, and duplicate tests |
| Continuous edging plan | Reel usage, trim and shortage by part | Fit and material selection test |
| Catalogue and estimate | Pack costs, discounts, waste, hardware and missing prices | CSV parsing and estimate arithmetic tests |
| Proposals | Four variants, client pricing, PDF and standalone HTML | Discount, tax, deposits, whole-pack pricing, snapshot sanitization |
| Cabinet integration | Design parts, hardware and purchased items transfer to estimates | Bill-of-materials integration test |

Run `node tests/ops-model.mjs` from the Cubbie3D directory for the model checks. The optional browser suite exercises downloads and print layout.


## Personal material buying list

In **AI assistant**, open **Material buying list** or ask “How much will this cost?” The list uses the current drawing, manual parts, shelf and sheet dimensions, on-hand sheets and offcuts, edging, and modeled fittings. It rounds purchase quantities to whole supplier packs or reels. The total includes priced lines, and pending lines remain visible.

Enter a city or ZIP to build **Search prices** and **Nearby suppliers** links. Clicking a link opens Google Search or Google Maps with the search terms and area. Check availability and enter the supplier, pack quantity, price in USD and date. You can also save the product link. Quotes belong to the project and are included in its local JSON backup. Use **Print buying list** for the shop or store. The list estimates materials and fittings, with tax, delivery and consumables entered or tracked separately.
