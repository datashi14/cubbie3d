# Workshop stock, estimates and project records

## Project library

Use **Projects** to start a named job, search by name, filter by material, or open its cutting plan or cabinet design. **Manage** supports renaming, duplication, JSON export, deletion, and a rolling history of ten manually saved revisions. Restoring a revision creates a separate project. Each JSON project import receives a fresh ID.

**Back up workspace** downloads projects, stock, supplier prices, offer settings, cabinet presets, and saved local revisions. **Restore backup** validates the file and asks before replacing those browser records. Download the backup before clearing site storage or moving to a different browser. Access to a server account and shared links are managed separately in the private library.

## Stock and edging

1. In **Material stock**, add a sheet, offcut or edge band. Dimensions are millimetres. A band uses its width, thickness, and the length of one reel. Quantity counts identical pieces. Enter a unit price to use the item in estimates.
2. Give the material the same name used on its parts. The optimizer can select sheets and offcuts by material. Include the thickness in material names when stocking the same decor in multiple thicknesses.
3. Open **Edge bands** to view the active cut list’s band allocation. The allocator sorts edges by descending length, adds 10 mm at each end, then selects the shortest compatible piece with room. Each edge occupies one continuous piece. Missing lengths appear next to the affected parts.
4. **Recover offcuts** saves qualifying rectangles from the current plan. The defaults accept a 150 × 400 mm piece or a 100 × 1,500 mm strip in either orientation. **Edit rules** adjusts the four thresholds. Repeating recovery on the same sheet layout skips previously saved leftovers.

Inventory quantities are entered by the operator. The estimator and band planner do not book consumption when previewing a job. Update the stock rows after cutting.

## Estimates and supplier prices

**Costing & offers → Job estimate** supports a manual cut list or a cabinet design. For a design, choose a single cabinet to inspect its bill. Area pricing uses the price of the first matching priced material in stock divided by its sheet area. The waste allowance increases board area. Edging uses the reel price per metre. Hardware uses the required pieces times the supplier’s per-piece price after discount. Purchased parts and paint can be priced through the supplier catalogue. Blank prices remain visible. A subtotal covers the priced items.

The supplier catalogue accepts manual entry, comma-separated values, semicolon-separated values, or cells pasted from a spreadsheet. Required headings are `sku`, `name`, `pack_qty` and `pack_price`. Additional headings are `supplier`, `discount`, `on_hand` and `minimum`. Existing article codes are updated on import. Review highlighted low stock in the catalogue.

```csv
sku,name,pack_qty,pack_price,supplier,discount,on_hand,minimum
PL-CLIP,Plinth clip,100,24.00,Sample supplier,10,50,10
```

## US dollar pricing

Enter stock prices, supplier pack prices, fixed discounts and additional charges in US dollars (USD). Estimates and new customer proposals use USD in every proposal language. The chosen language controls the placement of the dollar symbol and decimal separators.

Opening **Material stock** or **Costs & proposals** converts an empty legacy workspace to USD automatically. When it contains prices in another currency, select **Convert prices** and enter the number of US dollars per unit of the original currency using your chosen rate. This updates purchase prices, fixed discounts and extra charges in the workspace's projects and saved revisions. Percentages, quantities and measurements retain their values. An older standalone project with fixed amounts and no recorded currency asks for the same explicit rate. Published snapshots retain the totals and currency used when issued. Revoke an older link and publish the converted proposal to send a new dollar quote.

## Customer offers

Set the workshop name, logo, address, default markup, fitting, tax, deposit, validity, and terms under **Workshop settings**. New options inherit the current pricing defaults. Set the customer and issue date in **Customer offer**. Add up to four options with their own markup, labor, tax, discount, and additional charges.

Choose cut area and edge length, or whole sheets and reels. Whole-sheet pricing uses the optimizer’s sheet sizes and requires a price for the corresponding sheet size. A whole-reel estimate rounds the required edge length up to whole reels. The stock allocation view handles individual edge fit and trim. Choose a summary, trade breakdown, itemized lines, or grouping by cabinet. A whole-sheet estimate grouped by cabinet nests each cabinet separately.

A cabinet design contributes a rendered image to the proposal and PDF. The preview shows the selling price, discounts, tax, deposit, and balance. **Print / PDF** opens the browser print dialog. Proposal headings support English, German, Spanish, Portuguese, Polish and Russian. Customer text, article names, cabinet names and notes retain their entered language.

On a self-hosted server, sign in and select **Create share link** to publish a fixed snapshot containing the outward-facing document and the cabinet geometry. Check the preview before sharing. Revoke the current link and create another to publish changes. Direct links remain accessible to anyone who has the URL until revoked. Purchase prices, supplier records, margins, inventory, and draft settings are excluded from proposal snapshots.

## Implementation checklist

| Subtask | User-facing result | Verification |
| --- | --- | --- |
| Local library, exports and restoration | Independent copies, revisions, portable backup | Backup round-trip and invalid-import tests |
| Sheet and leftover tracking | Material/size stock and offcut rules | Rotation, threshold, and duplicate tests |
| Continuous edging plan | Reel usage, trim and shortage by part | Fit and material selection test |
| Catalogue and estimate | Pack costs, discounts, waste, hardware and missing prices | CSV parsing and estimate arithmetic tests |
| Proposals | Four variants, client pricing, PDF and share links | Discount, tax, deposits, whole-pack pricing, snapshot sanitization |
| Cabinet integration | Design parts, hardware and purchased items transfer to estimates | Bill-of-materials integration test |

Run `node tests/ops-model.mjs` from the Cubbie3D directory for the model checks. The server suite verifies share permissions and revocation.
