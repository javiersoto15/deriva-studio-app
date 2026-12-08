# Costos de carta — design handoff (design pass only)

Date: 2026-12-08 · Status: **design for review, no implementation, no prod writes, no merge, no deploy**
Extends: `docs/plans/2026-12-07-kitchen-purchasing-frontend-design-handoff.md` (D5 cost impact, D8/M7 portion preview, §13 rules)
Paper: file `01KPY2FP2KH33ASDC7SKRA10K7`, page "Admin · Compras de cocina · Diseño 7 Dic", row at y≈1969 to the right of the existing boards.
Screenshots: `docs/design/2026-12-08-costos-de-carta/` · reference images: `.../refs/`

All figures on the boards are **illustrative**. They are internally consistent so the review can check the arithmetic, but they are not prod data. Prod on 2026-12-08 has 0 recipes and 0 approved prices; board C4-A shows that state.

## 1. Boards

| Board | Paper name | File |
|---|---|---|
| R0 | Costos · R0 Referencias por componente | `R0-referencias.jpg` |
| C1 | C1 · Costos de carta — lista con cobertura (desktop 1440) | `C1-lista-1440.png` |
| C2 | C2 · Desglose del plato — insumos con factura (desktop 1440) | `C2-desglose-1440.png` |
| C3 | C3 · Historial de costo — escalones por factura aprobada (desktop 1440) | `C3-historial-1440.png` |
| C4 | C4 · Costos de carta — estados vacío, incompleto, carga y error | `C4-estados-1440.png` |
| M8 | M8 · Costos de carta — lista (mobile 390) | `M8-lista-390.png` |
| M9 | M9 · Desglose del plato (mobile 390) | `M9-desglose-390.png` |
| M10 | M10 · Historial de costo (mobile 390) | `M10-historial-390.png` |

## 2. Information architecture

- **Placement:** new sub-tab **Costos de carta** in /compras-cocina, between "Costo de recetas" and "Ventas". It reads data only. Creating or editing a recipe still happens in "Costo de recetas" (D8/M7). The "Crear receta" and "Ver insumos sin precio" links go there or to Facturas.
- **C1 / M8 — list.** One row per **active carta item** from the menu catalog. No item is dropped for lacking a recipe or a price.
  - Columns: Plato (+ recipe version and effective date in mono) · Categoría · Costo porción · Precio neto · Costo % · Último cambio (CLP and %, plus the approval date and which ingredient moved) · Cobertura (+ the next action).
  - Coverage strip: Con costo / Falta precio / Sin receta / Fuera de cocina. The four counts always add up to the total.
  - Filters: search, category chips, a coverage dropdown. Default sort is "falta acción primero".
  - "Oficial · facturas aprobadas | Escenario estimado" toggle. Official is the default. The estimate view is a separate scenario (§4).
  - "Precios aprobados al" date (Santiago calendar day).
  - Mobile uses chips: Todos · Por resolver · Con costo · Barra.
- **C2 / M9 — dish breakdown.** Reuses the D8 table vocabulary.
  - Columns: Insumo · Unidad (stock unit) · Por porción · Precio neto unitario · Proveedor · factura (folio + issue date, linked to the invoice) · Costo porción.
  - Summary panel: cost per portion, net price (gross carta price shown under it), Costo %. It also shows the last change: before → after, the sentence naming the ingredient, issue vs approval date, and a CTA to the history.
  - Sold units, commission and contribution stay in Contribución and are not repeated here.
- **C3 / M10 — Historial de costo.**
  - Base toggle: **Receta vN fija** (default) | **Receta de cada fecha**.
  - Range pills: 30 días / 90 días / Todo.
  - Summary: Hoy, Más bajo, Más alto, change across the range (from the first cost to today, with the counts of approvals and pending invoices).
  - **Step chart**, plotted on the **approval date**. The header states this, and the invoice issue date sits in the table.
  - **Change table** columns: Aprobada · Emitida · Factura · Qué cambió (ingredient before → after per unit, plus portion delta) · Costo porción before → after · Diferencia.
  - Mobile replaces the table with one sentence per event under a compact step sparkline.

## 3. Missing-data rules (normative)

1. **Never render 0 for absent data.** The labels are:
   - `sin dato`: no complete cost.
   - `no aplica`: outside the kitchen.
   - `sin comparación`: first cost, or no previous value.
   - `sin efecto · $0`: an approval that changed nothing. This is the only place `$0` appears, and it always carries the backend's reason: "mismo precio unitario (verificado)" or "más antigua que la factura vigente; no la reemplaza". It is never called "same price" unless the backend says so (C3: 29 nov and 06 dic).
2. **No partial totals.** If any recipe line lacks an approved price, the portion cost is `sin dato`. Known lines are listed, but not summed into a fake total (§13 of the 12-07 handoff). The footer says so in plain words.
3. **Coverage states**, all labelled and each with an action:
   - `Con costo` → Ver desglose.
   - `Falta precio · n` → names the ingredients. Each ingredient links to "Factura pendiente · revisar" or "Sin factura · subir factura".
   - `Sin receta` → Crear receta.
   - `Fuera de cocina · barra`: muted, with no recipe-cost promise.
4. **Pending invoices** never move the official line or the current cost. They show as a copper marker on the chart and a copper-ruled first row ("no cambia el costo hasta que se apruebe"), linked to the review.
5. **No baseline:** before the first complete cost, the chart shows a dashed "sin dato · sin línea base" box, not a line at zero. Dates are never reconstructed.
6. **Recipe changes** on the fixed-recipe basis appear as a dotted vertical rule and a muted table row: "no mueve esta base". The "Receta de cada fecha" basis shows them as steps. It needs backend support (gap G-C2).
7. **Same-day approvals** are one end-of-day step (Santiago) with one aggregate delta. The row lists each source invoice, ordered by approval time, with its ingredient deltas (C3, 04 dic: +$78 and +$36 = +$114). A late approval of an older invoice never replaces a newer one that already qualifies, and never rewrites earlier points (C3, 06 dic). See §6.0.
8. **Credits / notas de crédito:** shown only as far as the backend can tell them apart (`original_invoice_id` exists on purchase prices). Otherwise they are treated as an ordinary approval. No dedicated board until the contract says how a credit affects unit cost.
9. **Errors are not data states.** If the carta loads but costs fail, every row reads "sin leer" with a retry banner. It never reads "sin dato" or "sin receta" (C4-D). Loading shows skeleton rows, never a blank cost column (C4-C).
10. **Units:** per-portion quantities in g/ml/un; unit prices in the canonical stock unit (kg, l, un); CLP with Chilean thousands separators; Santiago calendar dates.

## 4. Provisional estimates

- The initial costing draft (`04_operations/2026-12-08-costeo-inicial-cocina/`) is allowed only as **Escenario estimado · no oficial**. The C2 variant shows it as a dashed copper panel beside the official breakdown, which still reads `sin dato`.
- The panel shows the estimated lines and their provenance: "fuente: costeo inicial 08 dic · borrador".
- It is never blended into the official cost, the C1 official columns, the Costo %, the history series, or invoice-backed COGS. This follows the backend constraint relayed on 2026-12-08.
- On C1 the toggle swaps to a scenario view. In that view every estimated cell carries an "estimado" label.

## 5. What the backend supports today (from `contract.gen.ts`)

| Need | Endpoint today | Enough? |
|---|---|---|
| Active carta items + gross price + category | `/admin/menu` (BFF `/catalog/menu`) | Yes for list rows. No explicit kitchen/bar scope. |
| Recipes vigentes for a date | `GET /admin/kitchen-recipes?service_date=` (id, version, effective_from, lines) | Current version only. Version history is not listable. |
| One dish's current cost | `POST /admin/kitchen-recipes/portion-preview` (per-line `invoice_id`, `unit_cost_clp`, `missing_stock_item_ids`, null totals) | Yes for C2. Lines lack supplier name, folio and issue/approved dates, and need a second lookup. |
| Price series per ingredient | `GET /admin/kitchen-ingredients/{id}/purchase-prices` (issue_date, approved_at, unit_cost, change_clp/percent, original_invoice_id) | Yes. A fixed-recipe C3 for **one** dish can be replayed client-side with one call per ingredient. |
| Per-invoice recipe impact | `GET /admin/kitchen-invoices/{id}/cost-impact` (previous/current/change per recipe) | Per invoice only. Building "último cambio" for 127 items means walking every invoice (N+1). |

**Conclusion.** C2 is buildable now with one extra lookup per invoice. C1's coverage and current cost are buildable with one portion-preview per recipe, but **"Último cambio" is not buildable without N+1**. A fixed-basis C3 is buildable for one dish. The historical-recipe basis is not.

## 6. Backend contract gaps (smallest additions)

### 6.0 Date semantics (confirmed by coordinator from live source, 2026-12-08)

Source: `internal/kitchencosting/report.go` `costingDay` and `costing.go` `addBasis` / `priceBases`.

- **Two dates, never collapsed into one field:**
  - `service_date`: the Santiago calendar day being costed. Eligible prices have `issue_date <= service_date`, and the recipe version must be effective on that day.
  - `as_of`: the knowledge-cutoff instant. Eligible prices have `approved_at <= as_of`.
- **Price selection among eligible prices:** newest `issue_date` wins. For equal issue dates, the later approval wins. Invoice ID is the final deterministic tie-break.
- **Consequence:** a late approval of an *older* invoice does not replace a newer invoice that already qualifies. A past "as of that day" value is never rewritten. This is shown in C3 / M10 as the 06 dic F 75600 row and hollow marker: `sin efecto · $0`, labelled "más antigua que la factura vigente".
- **Chart:** the x-axis is the Santiago **approval day**. Each point equals `costingDay(service_date = D, as_of = end of day D in Santiago)`. The issue date is table metadata.
- **Same day:** several approvals on one day draw **one end-of-day step**. The row lists the ordered source events, each with its ingredient deltas.
- **Baseline:** computed from the state **before `from`**: `service_date = from − 1`, `as_of` = end of that day. If there is no complete cost, it is a `gap` with reason `no_baseline`, never zero.
- **Pending invoices** never step the official line.
- **No-effect approvals:** an approval can have no cost effect for several reasons, such as the same unit price, being superseded by a newer issue date, an ingredient not in the recipe, or coverage still incomplete. The contract must say which; the UI never assumes "same price".
- **D5 `cost-impact`** is the vocabulary reference. It gates only by approval, so it **does not substitute** for historical timeline points.

Contract rule: G-C1 must take both `service_date` and `as_of`. If a day-only `as_of` is offered, it must be documented as an end-of-day Santiago cutoff and still be paired with an explicit `service_date`. A single ambiguous date field is not acceptable.

**G-C1 — batch carta snapshot (required for C1/M8).**
`GET /admin/kitchen-costs/menu?service_date=YYYY-MM-DD&as_of=<RFC3339 instant>` (both default to now in Santiago; manager/owner; no-store). Response:
```
{ service_date, as_of, totals: { costed, missing_prices, no_recipe, outside_kitchen, active },
  items: [{ menu_item_id, name, category_id, price_clp, net_price_clp,
            cost_scope: "kitchen" | "outside_kitchen",
            recipe: { id, version, effective_from, yield_portions } | null,
            coverage: "costed" | "missing_prices" | "no_recipe" | "outside_kitchen",
            portion_cost_clp: number | null, food_cost_pct: string | null,
            missing_stock_item_ids: string[],
            last_change: { approved_at, issue_date, invoice_ids: string[],
                           previous_cost_clp: number | null, new_cost_clp: number,
                           change_clp: number | null, change_pct: string | null,
                           kind: "increase" | "decrease" | "no_effect" | "first_cost",
                           no_effect_reason: "same_unit_price" | "superseded_by_newer_issue" | "incomplete_coverage" | null,
                           moved_stock_item_ids: string[] } | null,
            pending_invoice_ids: string[] }] }
```
`net_price_clp` comes from the backend so the UI never derives VAT. Every active item appears.

**G-C2 — dish/recipe cost timeline (required for C3/M10).**
`GET /admin/kitchen-costs/menu-items/{menu_item_id}/timeline?from&to&basis=fixed|historical`.
A sibling `.../recipes/{recipe_id}/timeline` covers Menú Ejecutivo options, which are keyed by date + course + option, not by menu item. Response:
```
{ basis, from, to, recipe: { id, version },  // version used for basis=fixed
  baseline: { service_date, as_of, cost_clp | null, coverage },  // state before `from`; null cost = gap
  events: [{ type: "invoice_approval" | "recipe_version" | "pending_invoice" | "gap",
             approved_on (Santiago day) | null, from?, to?, reason?: "no_baseline" | "missing_price",
             point: { service_date, as_of } ,   // end-of-day Santiago cutoff used for this step
             sources: [ordered by approved_at: { invoice_id, approved_at, effect: "price_change" | "no_effect", no_effect_reason? }],
             invoices: [{ invoice_id, folio, supplier_name, supplier_rut, issue_date, approved_at, is_credit }],
             changed_ingredients: [{ stock_item_id, name, unit, previous_unit_cost_clp | null,
                                     new_unit_cost_clp, portion_delta_clp }],
             recipe_version?: { from, to },
             previous_cost_clp | null, new_cost_clp | null, change_clp | null }] }
```
Each `invoice_approval` event is the end-of-day state for that approval day. Points are computed with the §6.0 rules, never with D5 impacts. `pending_invoice` events carry no cost fields.

- Same-day approvals are grouped by Santiago approval day, with per-invoice detail kept.
- Gaps and pending invoices are explicit events, never zero points.

**G-C3 — portion-preview line provenance (small, C2/M9).** Add `stock_item_name`, `supplier_name`, `folio`, `issue_date`, `approved_at` per ingredient line, or a top-level `invoices{}` map keyed by `invoice_id`. Today the UI needs one invoice read per distinct invoice.

**G-C4 — kitchen scope on menu items.** Folded into G-C1 as `cost_scope`. Without it, "Fuera de cocina" falls back to the category heuristic already used by the SumUp assist (coffee/beverage = bar). Bought-in pastry stays ambiguous under that heuristic.

**G-C5 — estimate scenario (optional, later).** `?scenario=estimate` on G-C1 and portion-preview. It returns separately flagged estimated lines with `{source, prepared_on}` provenance and never alters official fields.

**Resolved (2026-12-08):** both dates apply; see §6.0. The boards keep the approval-day axis with the issue date as metadata, and they include a late-approval / no-supersede example.

### 6.1 Delivered contract — backend draft PR #4 (deriva-studio-api), head `40c7f48b18a862c33b71a69299380e0ca56e48fc`

The draft PR delivers G-C1, G-C2 (the menu-item and recipe-ID timeline endpoints) and G-C3. G-C5 is deferred. No migrations. Frontend generation is checked: adding `costs` to the path allowlist in `scripts/kitchen-purchasing-types.mjs` yields 18 paths / 35 schemas, and `tsc` is clean. That generated output was not kept on this branch; regenerate it in the Costos implementation branch.

Deviations and their UI implications:
- **Snapshot scope.** Menu activity and selling price come from *today's* catalog. `service_date` / `as_of` apply only to recipe and purchase cost.
- **`cost_scope`.** Coffee and beverage are the explicit outside-kitchen rule. Bought-in pastry stays in kitchen scope until a real flag exists, so it can show "Sin receta" rather than "Fuera de cocina".
- **`last_change` = latest relevant approval, not latest cost change.** It holds one `invoice_id`. It can be `no_effect` even when an earlier approval that day changed the cost. That's why the C1 column is now labelled **"Última aprobación"**: it shows kind and reason as returned, and the history is where the cost-moving steps live. `no_effect_reason` also allows `rounded_to_same_cost`; copy: "redondea al mismo costo".
- **Timeline chart uses `closing_cost_clp`.** That is one shared daily close per dated point. Each event's `previous/new/change` is *sequential attribution* when a recipe change, price eligibility and approvals land on the same day. Table rows show the attribution; the chart step uses the close.
- **New event `price_eligibility`.** A previously approved invoice with a future issue date becomes eligible on its issue date. Render it as its own row ("factura aprobada antes, vigente desde su fecha de emisión") and a step on that day. Gap reasons now include `no_recipe`. `previous_unit` appears when ingredient units differ; show "antes en {unit}".
- **Fixed basis.** Pins the menu recipe in force at the end of the range, or the exact `recipe_id` supplied. Recipe-version events are annotations only, matching the dotted rule on C3. Historical Ejecutivo recipes apply on their edition date. Range is at most 366 days inclusive, `to` can't be in the future, and today's close is the request instant: label it "hasta ahora".
- **Cost basis wording.** Ingredient prices are *approved replacement cost*. A nonrecoverable-VAT invoice is not necessarily net cost, so the C2 column is now **"Costo unit."** (was "Precio neto") and the footer says "costo de reposición aprobado". Official calculations keep the existing backend policy.

## 7. Reference lock (R0)

| Component | Winner | Taken | Rejected |
|---|---|---|---|
| Cost list | Square Item library (Mobbin) | Filter chips above the table, status pill per row | Lemon Squeezy (low density); Xero cost price (blank cost does not say why) |
| Cost columns | Fresha margins (Mobbin) | Cost / price / % aligned columns | — |
| Breakdown | Fourthwall price breakdown (Refero) + own D8 | Parts → total, with an explanation per part | — |
| Supplier per line | Shopify PO (Refero) | Supplier + unit cost per line | — |
| Trend | Klarna price history (Mobbin) | Step line, range pills, low/now summary | Quicken (smoothed area invents values between invoices) |
| Change list | Pinterest Ads before/after (Mobbin) | Before/after columns with a fixed date column (Column changelog) | — |
| Mobile change list | Xero History & notes (Mobbin) | One sentence per event | — |
| Mobile detail | Fidelity iOS (Mobbin) | Detail rows with an explicit "as of"; eBay summary figures over the chart | — |
| Empty state | Polar (Refero) | One cause line + one action | Xero blank cost (what we avoid) |

Source links are listed in the R0 board captions and in the 12-07 handoff §9 workflow.

## 8. Not covered / follow-ups

- No 320/375 px pass yet. Rows are built with `min-width: 0` and wrapping in mind; check at implementation.
- No Paper board yet for the "Receta de cada fecha" basis or the estimate scenario on C1. Both are described above and wait on G-C2 / G-C5.
- Menú Ejecutivo options aren't carta items. A follow-up could add an "Opciones del Menú Ejecutivo" section keyed by date + course + option, using the G-C2 recipe timeline.
