# Compras de cocina — front-end design handoff

Status: **approved for implementation** (2026-12-07, coordinator on the founder's behalf, including D7–D9 and M6–M8). Implemented on branch `feat/kitchen-purchasing-admin`; see §16 for what shipped in code, measured limits and open gaps. Nothing is deployed and the backend PR is not merged.

- Backend source of truth: draft PR `javiersoto15/deriva-studio-api#1`, head **`f58bb297`** (unmerged), `docs/openapi.yaml`. Where the PR and `docs/plans/2026-12-07-kitchen-invoice-backend-implementation.md` differ, the PR wins.
- PDF/OCR prefill (user-approved) is on the PR since `bf0de79`: `extraction_status`, `extraction_method`, `extraction_warnings` and per-line `uncertain_fields`, with OpenAPI updated.
- The design gaps (§8) were answered by the backend session on 2026-12-07 (`edccd56`). SumUp sales import and portion preview arrived at `f58bb297` (§11–§13); both verified against the local `openapi.yaml` at that head.
- Paper: Deriva Studio file, page **"Admin · Compras de cocina · Diseño 7 Dic"** — https://app.paper.design/file/01KPY2FP2KH33ASDC7SKRA10K7/p-S-0

## 1. Artboards

| Board | Size | What it decides |
|---|---|---|
| D1 Facturas | 1440×900 | Inbox with status chips and counts; upload panel (XML or one-page PDF, duplicate-file state); owner sync pill. |
| D2 Revisión de líneas | 1440×900 | Decisions on the left and the original on the right. Shows confirm, modify and exclude; Lechuga escarola → Lechuga; one-time vs remembered mapping; measured weight vs fixed conversion; partial receipt (8 of 10 kg); ambiguous SKU; reconciliation panel. |
| D3 Aprobar con stock | 1440×900 | Approval sheet with sync on. Shows the ledger of what posts, a line already counted, a possible-duplicate decision (link / already in count / add with note) and the price change note. |
| D4 Estados | 1440×900 | Stale invoice revision, changed settings revision, stock revision or count overlap, uncertain-response retry with the same `request_id`, both approved outcomes, and the error-code → Spanish copy map. |
| D5 Precios y reportes | 1440×900 | Recipe cost impact (Ensalada proteica ME, regular dishes, "sin dato"), supplier price series, the owner-only sync toggle and the contribution report framed as a SumUp export with no POS. |
| D6 PDF con OCR | 1440×900 | Partial OCR read: banner, dashed "¿dudoso?" header fields, uncertain line fields, an unreadable row with "+ Agregar línea", net gap, and received quantity always required. |
| D7 Ventas SumUp | 1440 | Sales import review: product groups → Carta / Ejecutivo / Excluir, source-row evidence panel (lunch choices, refund link, served/not served/no sé, per-row fee), locked tip summary, disabled save until every group is mapped. |
| D8 Calcular porción | 1440 | Temporary portion quote for a regular carta dish (2,4 kg ÷ 12 = 200 g), per-portion net price and fee → food cost % and contribution, explicit "Guardar como versión". |
| D9 Ventas y porción · estados | 1440 | Upload + import list, duplicate 409, invalid CSV, stale review, missing ingredient price, Menú Ejecutivo option (cost only), contribution with gaps, preview/save errors. |
| M1–M5 | 390×844 | Mobile list, line review, line sheet, approval with duplicate, and the OCR partial read. |
| M6–M8 | 390×844 | Mobile sales groups with disabled save, sales-row sheet (choice/refund/fee), and portion quote. |
| R0 Referencias | 1440 wide | Per-component reference board: 2–4 image candidates from Refero + Mobbin, winners marked, rejects captioned. |

## 2. Where it lives

- Route: `app/(admin)/compras-cocina/` (`/compras-cocina`), a sibling of `stock-cocina`. Reuse `kitchen.css` tokens; add `compras.css` only for split-pane and ledger rules.
- Nav: add "Compras de cocina" to the kitchen top nav **only when the resolved role is manager or owner**. Admin console gets a card. `kitchen_stock` never sees the entry; the backend returns 403 anyway.
- Register the route wherever `/stock-cocina` is registered: `src/sw/routing.ts` network-only list (and its test in `tests/kitchen-stock/proxy.test.ts`), plus the admin-host routing. This follows the memory rule that every new admin or companion prefix needs its own allowlist entry.
- Sub-tabs: Facturas · Precios por ingrediente · Costo de recetas · **Ventas** · Contribución · Ajustes. Ajustes is read-only for managers. (D1–D6 were drawn before Ventas existed; the tab row gains Ventas at build.)
- Proxy: `app/api/kitchen-purchasing/...` via `forwardStockRequest`, following `app/api/kitchen-stock/route.ts`.
- Client: `src/kitchen-purchasing/{client,types,model}.ts`, mirroring `src/kitchen-stock/` (`KitchenRequestError` with `status`, `code`, `ambiguous`). Regenerate `src/api/schema.ts` with `npm run api:types` once the backend PR merges; do not hand-write contract types that drift.

### Upload transport

Supplier invoices are usually one-page PDFs (founder, 2026-12-07), so the standard proxied upload is fine and the 4.5 MB Vercel body limit is not a concern. Dropzone copy: "XML o PDF de una página". A synthetic one-page scan finished in 0.97 s locally (backend, including fixture rasterization) against the proxy's 10 s timeout. Live proxy timing is still unmeasured; check it on the first preview. If the upload response is lost, the user re-uploads: `409 duplicate_source` returns `existing_invoice_id`, so the UI opens that draft.

## 3. Review state (server-owned)

Every invoice in list, detail and mutation responses carries `review_state`, `lines_pending` and `lines_blocking`. The UI renders it; it does not re-derive it.

| `review_state` | Display | Chip |
|---|---|---|
| `needs_review`, `lines_blocking > 0` | Bloqueada · N líneas | oxblood `#8E2A1C` |
| `needs_review`, PDF with `extraction_status` `partial`/`needs_review` | Revisar lectura | copper bar + `#7A4A12` |
| `needs_review` otherwise | Por revisar · N líneas (`lines_pending`) | copper bar |
| `ready` | Lista para aprobar | green |
| `approved_synced` | Aprobada · stock sumado | green text |
| `approved_unsynced` | Aprobada · sin stock | muted |
| `credit_linked` | Nota de crédito · solo precio | muted |

- `ready` means no known review or receiving-evidence gap under the current sync mode. **Approval can still conflict** (stock or settings changed), so the approval sheet keeps its recovery paths.
- The "Revisar lectura" split inside `needs_review` is a display refinement from extraction fields, not a separate state.
- D1 filter chips map to `GET /admin/kitchen-invoices?review_state=…&supplier_rut=…`, followed by `before`/`limit` pagination. Chip counts come from the filtered requests, not from one page.

Copper is a bar or marker only, never a fill. Attention text uses `#7A4A12` on `#FBF3E8`.

## 4. Line review rules the UI enforces before PATCH

- Every extracted line needs a decision: `confirm`, `modify` or `exclude`. Exclude asks for a reason. Excluded amounts stay in reconciliation and are not struck through.
- Mapping:
  - The default is **"solo esta factura"** (one-time).
  - **"Recordar para este proveedor"** sends `save_mapping: true` with `mapping_revision`. The key is supplier RUT + product key + purchase unit + pack.
  - Ingredient picker: `GET /admin/kitchen-stock` (managers and owners are allowed).
  - "También facturada como…": `GET /admin/kitchen-ingredients/{item_id}/purchase-mappings` → `{mappings}` with `supplier_name`/`supplier_rut`, `source_label`, `purchase_unit`, `pack`, `stock_unit`, `conversion`, `revision`, `reviewed_at`. Shown under the chosen ingredient, e.g. "Lechuga escarola · Andes Frescos · 12 un".
- Conversion offers two choices: "peso medido en esta entrega" (needs measured-quantity evidence) or "conversión fija" (fixed pack to base unit). An unknown conversion blocks the line.
- **Received quantity is always a separate, required input, including on clean XML and OCR reads.** If received differs from invoiced, ask for receipt-difference evidence. The cost uses the invoiced quantity; stock uses the received quantity. The shortage shows as disputed (e.g. $4.000 no recibido).
- OCR fields:
  - Header fields with an `uncertain` warning render dashed, with "¿dudoso?" and "verificar". Editing or explicitly confirming the value clears the marker locally.
  - Lines with `uncertain_fields` underline those fields.
  - The unreadable-rows warning renders the "+ Agregar línea" card.
- Approve stays disabled with the reason inline ("Faltan 4 líneas", "faltan 3 líneas y 1 fila") and never hides the button.
- The reconciliation panel shows net + IVA + exempt = total ✓ or the difference. "Líneas suman X de Y" shows the line gap.

## 5. Approval, sync and recovery

- Read settings before opening the approval sheet. Send `expected_settings_revision` and a client-generated `request_id`. Keep the `request_id` in memory and in sessionStorage keyed by invoice, so it can be reused for retries.
- Sync off: the sheet says the approval records prices and costs, and stock does not move.
- Sync on: the ledger lists, per line, add N / link to movement / already in count. Only the owner can change sync (D5). Copy: "Aplica solo a aprobaciones futuras."
- Link choices come from `GET /admin/kitchen-ingredients/{item_id}/receipt-candidates?received_at=<RFC3339>&quantity=<n>&limit=<n>`. It returns `stock_revision`, `stock_unit` and `candidates[]` with `movement_id`, `action` (`link_existing` | `included_in_count`), `quantity`, `observed_at` (physical counts), `recorded_at`, `revision`, `actor_id`, `actor_name`. Delivery movements already claimed are excluded. Render each as "Entrada 6 kg · 05 dic 09:40 · Camila" or "Conteo físico · observado 04 dic 18:10". Send the returned `stock_revision` with the line decision.
- Owner toggle shows "Cambiado por {updated_by_name} el {updated_at}" when the settings response has those fields; omit the line otherwise.

**Error contract.** Purchasing validation and conflict responses are `{error, code, line_number?, field?, movement_id?, existing_invoice_id?, latest?, latest_settings?}`. Switch on `code`; never parse `error`. Use `line_number` + `field` to anchor the message on the line or field.

| `code` | UI |
|---|---|
| `invoice_revision` | Banner "Alguien guardó esta factura mientras revisabas". `latest` is the current invoice: show which lines differ from the user's unsaved decisions (compare by line number) and let them keep or take each, then re-save on `latest.revision`. |
| `settings_revision` | Banner: the sync mode changed. Re-render the sheet from `latest_settings` before anything is retried. |
| `stock_revision_changed`, `receipt_count_overlap`, `physical_count_required` | Back to the line (`line_number`), reload its receipt candidates, then a per-line decision. |
| `possible_existing_receipt` | D3 three-way decision on `line_number`, with `movement_id` preselected as the link option. |
| network error / 5xx / timeout on approve | "No sabemos si se aprobó". Retry with the **same** `request_id`. An identical retry returns the stored result. |
| `request_reused` | The payload changed under the same id. Generate a new id only after the user re-confirms. |
| `duplicate_source` on upload | "Este archivo ya está cargado" → "Abrir factura" linking `existing_invoice_id`. |
| validation codes (`exclusion_reason_required`, `received_quantity_required`, `invalid_conversion`, `ambiguous_supplier_sku`, …) | Inline on `line_number`/`field`; the map in D4 has the Spanish copy. |

**Original file.** The side pane loads `GET /admin/kitchen-invoices/{id}/source?disposition=inline` (`application/pdf` or `application/xml`, with a generated filename). "Descargar original" uses the default attachment response. The proxy must pass `Content-Type` and `Content-Disposition` through. Render PDF in an `<iframe>`/`<object>`; render XML as escaped, formatted text, never as HTML.

## 6. Costing and reporting placement (D5)

- Cost impact is per invoice (`/cost-impact`). It lists regular dishes and Menú Ejecutivo courses by service date, including the fondo and Ensalada proteica, with before and after replacement cost per portion. Missing prices or recipes show as "sin dato" and are never treated as 0.
- The price series per ingredient compares the same supplier, product, pack and basis only. Shortages show as admitted vs disputed.
- Contribution:
  - Labelled "estimación con costo de reposición".
  - Never "valor de inventario".
  - Sales come from a **reviewed SumUp import** (`sales_import_id`, §11), not live POS. See §12 for the contribution states.
- Credits are price-only. No physical-return UI in the pilot.

## 7. Responsive notes

- Desktop: the split pane is fixed at 60/40. The original pane is sticky; the line table scrolls.
- Below 1024 px, the original becomes a full-screen "Original" view reached from the header link.
- Mobile:
  - Lines are cards. Tapping one opens the line sheet (M3), which has the decision, ingredient, conversion and received quantity, with one sticky primary action.
  - Approval is a full-height sheet (M4).
  - 44 px touch targets; 52 px primary buttons.
- Verify at 320, 375, 390, 430 and desktop. Long supplier names and RUTs must wrap; money is right-aligned in tabular numerals.

## 8. API gaps — resolution at `edccd56`

Sent to the backend session ("Invoice-to-Inventory Cost Tracking Planning") on 2026-12-07. The backend reports full Go tests, vet and disposable-Postgres scenarios passing. Nothing was deployed or merged.

| # | Gap | Resolution | Where in this doc |
|---|---|---|---|
| G1 | No review state | **Done.** `review_state`, `lines_pending`, `lines_blocking` on list, detail and mutations. | §3 |
| G2 | String-only errors | **Done.** `error` kept plus `code`, optional `line_number`, `field`, `movement_id`, `existing_invoice_id`, `latest`, `latest_settings`. | §5 |
| G3 | Duplicate upload without id | **Done.** `duplicate_source` returns `existing_invoice_id`. | §2, §5 |
| G4 | No list filters | **Done.** `supplier_rut` and `review_state` query filters. | §3 |
| G5 | Ingredient search / sibling mappings | **Done.** Catalog via `GET /admin/kitchen-stock`; `GET /admin/kitchen-ingredients/{item_id}/purchase-mappings`. | §4 |
| G6 | Receipt candidates | **Done.** `GET /admin/kitchen-ingredients/{item_id}/receipt-candidates`. | §5 |
| G7 | No diff on stale revision | **Done (snapshot, not diff).** `latest` / `latest_settings` in the 409; the client compares. | §5 |
| G8 | Settings audit | **Done.** `updated_by`, `updated_by_name`, `updated_at` when available. | §5 |
| G9 | No inline original | **Done.** `?disposition=inline` with real content type and filename. | §5 |
| G10 | Physical returns | **Out of pilot** (decision). | §6 |
| G11 | SumUp import | **Out of pilot** (decision); contribution uses reviewed sales input. | §6 |
| G12 | OCR fields | **Done** at `bf0de79`. Warning codes to map: `pdf_unreadable`, `scan_pages_unreadable`, `page_limit_reached`, `embedded_text_unavailable`, `pdf_some_rows_unreadable`, `pdf_some_amounts_uncertain`, `pdf_*_uncertain` per header field. | §4 |
| G13 | Upload size / timeout | **Not a concern.** One-page PDFs; 0.97 s locally. Measure the live proxy once on preview. | §2 |
| G14 | Stale OpenAPI copy | **Done** at `bf0de79`. | — |

Remaining front-end follow-ups:
- Regenerate `src/api/schema.ts` from the PR's `openapi.yaml` once it merges. Before then, type against `edccd56` but do not commit generated types.
- Add proxy routes for `purchase-mappings`, `receipt-candidates` and `source?disposition=inline`.
- Paper boards D1, D3, D4 and D5 already depict these capabilities (filters with counts, duplicate link, candidate choice, "cambiado por"). D4's recovery copy should be checked against the `latest`-snapshot compare flow at build time.

## 9. References (per component, images on Paper board R0)

| Component | Winner | Rejected / support |
|---|---|---|
| Review with original | Mercury bill review (Mobbin) + Mercury invoice review (Refero) | Airwallex, Xero |
| Invoice inbox | Acctual tab counts + Xero row density | QuickBooks, Deel (KPI/SaaS) |
| Remembered mapping | Copilot inline category + Rocket Money "create rule" | Monarch, Quicken rule builders |
| Upload | Chatbase inline dropzone + constraints | Fireflies, Lindy (modal); REKKI mobile support |
| Partial receipt | 7-Eleven item issue (quantity + reason) | Afterpay, Walmart |
| Mobile line sheet | Rocket Money iOS + YNAB | Airwallex iOS |
| Blocking / conflict | Remote banner | — (Dub warning on Refero as a second) |
| Owner setting | Grammarly team toggle + Airwallex "Going forward…" | Salesforce |
| Price / recipe impact | No reference — original | Shopify PO, Retool as partial support |
| Sales import review | Attio "Review values" (Mobbin) + Rox "Review your mappings" (Refero) | Klaviyo / Fresha / HubSpot column mappers (wrong job: SumUp format is fixed) |
| Portion quote | Jobber quote lines + costs/margin (Mobbin) + Fourthwall "Costs breakdown" (Refero); mobile Alma yield + Recime stepper | Posh KPI cards |

## 11. Ventas SumUp — import and review (D7, D9 A–D, M6, M8)

Contract at `f58bb297`: `GET/POST /admin/kitchen-sales-imports`, `GET /admin/kitchen-sales-imports/{import_id}`, `PUT /admin/kitchen-sales-imports/{import_id}/review` (`KitchenSalesReview {expected_revision, mappings[], evidence[]}`). POST body is the raw `text/csv`.

**Upload (D9 A–C).**
- Dropzone copy: "Arrastra la exportación detallada de SumUp · CSV en español · hasta 8 MB y 20.000 filas". Check size on the client before sending; the server is authoritative (`413` over 8 MiB).
- `409` with `existing_import_id` → "Este archivo ya está importado" + "Abrir importación existente". No second import is created.
- `invalid_sales_export` / `invalid_sales_export_row` → "No parece la exportación detallada de SumUp", naming the missing column or the row number when `field`/`detail` provide it. Never suggest a SumUp menu path we haven't verified.
- The import list shows period (`from`–`to`), `line_count`, and a derived state: **Sin revisión guardada** (`reviewed_at` empty) or **Revisada {fecha}**. A reviewed import that is reopened in the UI stays "Revisada"; reports keep using the last saved revision until a new review is saved.

**Review (D7 desktop, M6 mobile).**
- One row per `products[]` group: name, category/SKU, row count. Scope control: **Carta** (with menu-item picker) · **Ejecutivo** · **Excluir**.
- Groups start **unassigned**; nothing is pre-selected or guessed. Unassigned groups sort first and carry a copper bar.
- **Tips** have no `product_key`. They are a read-only summary row: "Propinas excluidas · N filas · $X". Never mappable (`tip_cannot_be_mapped`).
- **Reopening:** reconstruct each group's scope from `lines[].excluded` and `lines[].sale` (`menu_item_id`, `executive`). A refund-only group may have no recoverable mapping: show it unassigned with "Vuelve a elegir: un grupo solo de reembolsos no guarda su asignación al reabrir". Never default it.
- **Save:** the PUT needs a mapping for **every** group and there is no draft-save route. "Guardar revisión" is visibly disabled with the reason ("asigna 2 grupos: Bowl quinoa, Reemb. ensalada") until all groups are mapped. It enables regardless of optional evidence.
- "Usar en contribución" is enabled only for an import with a persisted review.
- `sales_import_revision` (409) → reload the saved import and mark the user's unsaved choices so they can reapply them (D9 D).

**Row evidence (D7 right panel, M8).** All optional; whatever is left blank becomes a named gap in Contribución, never a guessed value.
- Menú Ejecutivo rows: entrada / fondo / bebida / queque choices, only when the operator has the evidence. "Dejar sin elección" is explicit.
- Refund rows: link candidates are sales with the **same resolved menu item or scope**, dated **no later than the refund**, possibly from a different product group (labelled "otro grupo, misma opción"). "Sin vincular" is allowed, except when "No se sirvió" is chosen, which requires a linked sale. Disposition: Sí, se sirvió / No se sirvió / No sé (`served` / `not_served` / `unknown`).
- Variable fee per row: blank renders "sin dato", never `$0`.
- Map refund validation codes inline on the row: `refund_exceeds_original_net`, `refund_exceeds_original_quantity`, `refund_original_product_mismatch`, `refund_original_required_or_invalid`, `refund_has_choices`, `sale_has_refund_evidence`, `excluded_sale_has_evidence`.

Footer copy, always visible: "Nada descuenta stock de cocina ni conecta SumUp en vivo."

## 12. Contribución with a reviewed import (D9 G)

- Pick a reviewed import; send `sales_import_id`. The date range is bounded to the import's `from`–`to`. The UI can't pick days outside the file (`report_outside_sales_import`).
- Show `net_sales_clp`, `tips_excluded_clp` (informational), `variable_fees_clp` (+ "incompletas" when `variable_fees_incomplete`), `known_replacement_cogs_clp`.
- Any `null` value (`replacement_cogs_clp`, `contribution_clp`, `after_fixed_costs_clp`, `contribution_margin_pct`) renders **"sin dato"**, never 0.
- "Por qué falta (N)" lists `gaps[]` with Spanish labels:

| `code` | Label |
|---|---|
| `recipe_missing` | Falta receta |
| `executive_choices_missing` | Falta elección del Ejecutivo |
| `ingredient_price_missing` | Falta precio de ingrediente |
| `refund_disposition_unknown` | Reembolso sin saber si se sirvió |
| `refund_original_missing` | Reembolso sin venta original |
| `sale_mapping_missing` | Venta sin asignar |
| `service_days_missing` | Faltan días de servicio |
| `stock_observation_missing` | Falta conteo físico |
| `stock_balance_or_movement_missing` | Falta saldo o movimiento de stock |
| `internal_use_or_waste_missing` | Falta merma o consumo interno |
| other | show `detail` as-is |

## 13. Calcular porción — `POST /admin/kitchen-recipes/portion-preview` (D8, D9 E–K, M7)

- Lives in **Costo de recetas** as "Calcular porción". Two input modes: **Receta guardada** (`recipe_id` + `service_date`) and **Borrador de lote** (`yield_portions` + `lines[]` with `stock_item_id`, `unit`, `quantity`). Never send both.
- Units are the ingredient's **current Stock de cocina unit**, not the supplier's invoice unit. Display tweak only: a per-portion quantity below 1 kg or 1 l may render as g or ml (0,2 kg → 200 g). Send and store the stock unit.
- The table shows batch quantity, `quantity_per_portion`, price used (`unit_cost_clp` per stock unit + "Ver factura" linking `invoice_id`), `batch_cost_clp`, `portion_cost_clp`.
- "Ver factura" is a plain link. Show supplier or folio only if the frontend already has them from the invoice.
- **Unknowns:** an ingredient in `missing_stock_item_ids` shows "sin precio". Totals the backend returns as `null` render "sin dato". Known per-ingredient quantities and costs stay visible. Never sum the known lines into a fake total. Link to that ingredient's price history.
- **Regular carta dish (D8):** optional inputs "Precio neto por porción" (`net_selling_price_clp`) and "Comisión por porción" (`variable_fee_clp`) → `food_cost_pct` and `contribution_clp`, both labelled per portion.
- **Menú Ejecutivo course or option (D9 F):** show component cost only. No price, food-cost or contribution inputs, because the menu is sold whole. Copy points full-meal economics to Contribución.
- **Quote vs version:**
  - The preview never saves; the header says "Cotización temporal · no guarda nada".
  - "Guardar como versión…" opens an explicit panel:
    - **Plato de la carta** (menu item), or
    - **Opción del Menú Ejecutivo** (`executive_date`, `course`, `option`).
  - The panel also asks for `effective_from` and states the outcome: "Esto crea la versión N; los días anteriores siguen con la N−1". It posts `POST /admin/kitchen-recipes` with `expected_version`.
  - A stale version → "Alguien guardó la versión N antes", keeping the quote on screen.
- **Errors (D9 H–K):**
  - Zero or empty yield → "El rinde debe ser mayor que 0" on the field.
  - Duplicate ingredient → "{Ingrediente} aparece dos veces · suma las cantidades".
  - `404` on `recipe_id` → "Esa receta no está vigente el {fecha} · cambia la fecha o calcula como borrador".
- **Mobile (M7):** yield stepper and date at the top, ingredient cards (batch → **per portion** in bold, unit price), per-portion price and fee block, sticky footer with cost per portion and "Guardar como versión…".

## 14. Acceptance criteria for the additions

Sales import
1. Uploading the same CSV twice shows "Este archivo ya está importado" with a working link to `existing_import_id`; no second import appears in the list.
2. A non-SumUp CSV shows the invalid-export message; nothing is created.
3. A new import opens with every non-tip group unassigned; no scope or menu item is pre-selected.
4. Tips appear only as "Propinas excluidas" with count and amount; they have no scope control.
5. "Guardar revisión" is disabled, with the names of the unassigned groups, until every group has a scope (and a menu item when scope is Carta). It enables even if Ejecutivo choices, refund links or fees are missing.
6. "Usar en contribución" is disabled until the review is persisted; after reopening, Contribución still uses the last saved revision.
7. Reopening a reviewed import restores scopes from line data. A refund-only group shows unassigned with the re-select message.
8. Refund link candidates are limited to the same resolved menu item or scope, on or before the refund date, across groups. "No se sirvió" can't be saved without a link.
9. A blank fee renders "sin dato", never `$0`, on desktop and mobile.
10. A stale save (`sales_import_revision`) reloads the saved import and flags the unsaved choices.

Contribution
11. The date range can't extend outside the selected import's `from`–`to`.
12. Every `null` money or percentage shows "sin dato"; `gaps[]` render with the Spanish labels in §12.

Portion preview
13. 2,4 kg pollo with yield 12 shows 200 g per portion and the backend's portion cost; the totals match the response exactly (no client recomputation).
14. If any ingredient is in `missing_stock_item_ids`, known ingredient rows keep their costs, and the batch, portion, food-cost and contribution values show "sin dato".
15. Food cost and contribution appear only for a regular dish with a per-portion net price entered (contribution also needs the fee). The Menú Ejecutivo option view has no price inputs.
16. No preview call creates a recipe version. Only "Guardar versión N" posts to `/admin/kitchen-recipes`, after a target (carta dish or dated ME course and option) and `effective_from` are chosen.
17. All screens fit 320–430 px without horizontal scroll; tap targets ≥ 44 px; save buttons stay reachable in a sticky footer.

Contract notes (non-blocking):
- (a) `KitchenSalesImport` doesn't echo per-group scope; the UI reconstructs it from lines.
- (b) There is no import status beyond `reviewed_at`.
- (c) `KitchenSalesImport` has `created_at` but no `created_by`, so no uploader is shown.
- (d) The recipe list has no display name; use the menu-item name or the ME course and option.

## 15. Gate

The order is: Paper review, then founder approval, then the build plan. No `vercel` command runs, and the backend PR is not merged, from this design session. If copy or visuals change after review, update Paper first.

Status 2026-12-07: the coordinator reviewed D7–D9 and M6–M7 and approved them for frontend implementation. Build authorization is a separate step. (§10 was renumbered to §15 so the additions read in order.)
Status update: build authorized the same day. See §16.

## 16. Implementation notes (branch `feat/kitchen-purchasing-admin`)

Route `/compras-cocina` (also `/admin/compras-cocina`), linked from Stock de cocina and the admin console. Tabs: Facturas, Precios, Recetas y porción, Ventas, Contribución, Ajustes. All business rules, roles and stock controls stay on the backend.

**Contract.** `src/kitchen-purchasing/contract.gen.ts` is generated from `openapi.yaml` at `f58bb297` with `npm run api:types:kitchen-purchasing -- <openapi.yaml> <sha>`. The header records the sha and the spec's sha256. The app does not need the backend merged to build.

**BFF.** `/api/kitchen-purchasing/[...path]` → `src/server/kitchen-purchasing-proxy.ts`, a fixed allow-list. Every browser path maps to one backend route. IDs are validated, only listed query keys are forwarded, and the Firebase bearer is passed through. It caps request bodies at 4 MB (413 `upload_too_large`) and allows invoice types pdf/xml only. Responses are no-store, and Retry-After and Content-Disposition pass through. Network loss becomes 502, a timeout 504. Both count as an ambiguous write on the client. The service worker treats the page and the API as network-only. CSP `frame-src` adds `blob:` for the authenticated PDF preview.

**Measured payloads (real local backend, synthetic SumUp CSV).** Vercel Functions cap bodies at 4.5 MB.

| Rows | POST CSV | upload / unreviewed GET | review PUT request | PUT response / reviewed GET |
|---|---|---|---|---|
| 4,033 (pilot month) | 0.42 MiB | 1.18 MiB | 0.29 MiB | 1.83 MiB ✅ |
| 10,000 | 1.05 | 2.93 | 0.74 | 4.56 MiB ❌ |
| 20,000 | 2.11 | 5.87 ❌ | 1.46 | 9.11 ❌ |

The first route to fail is the review PUT response and the reviewed GET, at about 9,900 rows. The frontend keeps **pilot gates of 9,000 CSV records and 4 MB**. It counts RFC 4180 records, including quoted multiline fields, and does this in the browser before any request. The gate is a pilot limit, not a guarantee. Lifting it needs paged lines *and* slim mutation responses together; a PUT-only change leaves GET and POST exposed. Live Vercel proxy timing is not measured (no deploy).

**Recovery.** A duplicate CSV opens the existing import (`existing_import_id`). A duplicate invoice opens the existing invoice. An ambiguous save re-reads the last persisted review and compares before allowing a retry. An ambiguous approval retries with the same `request_id`, kept per review fingerprint in sessionStorage. The sales review is a full replacement. Reopening rehydrates every mapping and all evidence, and a known $0 fee survives because `variable_fee_unknown` is not set. Refund-only groups cannot be recovered from the backend echo, so they are listed for re-selection.

**Menú Ejecutivo option IDs.** The exact saved `option` from the effective dated recipe is used whenever one exists. A new option uses the shared slug helper (`src/kitchen-purchasing/options.ts`) as a pilot fallback, scoped to date and course, with empty-slug and collision validation. A stored ID is never re-slugged. Choices come only from explicit reviewer evidence and are never assigned automatically.

**Gaps.**
- (e) There is no role endpoint. The nav entry shows for every signed-in admin, and the page and owner setting handle 403 from the backend. This deviates from §2.
- (f) There is no Executive option catalog beyond recipes and the published course names.
- (g) Payload gate as above.

**Verification.** Recorded in `docs/verification/2026-12-07-kitchen-purchasing-frontend/` (`browser-run.json` plus screenshots at 1440/430/390/375/320).
- Unit tests: `npm run test:kitchen-purchasing`.
- Real backend through the BFF: `tests/kitchen-purchasing/integration.local.mjs`.
- Browser run: `tests/kitchen-purchasing/browser/run.mjs`. Firebase sign-in is stubbed with local static tokens; the BFF and backend are real, and the two network-failure cases are mocked and labelled.

