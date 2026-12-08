# Kitchen depletion & reconciliation — verification (2026-12-07)

Contribución › **Inventario del período** in `/compras-cocina`. The section is report-only: it never writes to the stock ledger and never deducts sales automatically.

## How these were produced

- Backend: `13_companion_backend` at `9db1158` (`docs/kitchen-depletion-contract`), built locally against an isolated synthetic DB (`deriva_kitchen_depletion_fe_20261207`) using local static tokens.
- Webapp: Next dev BFF on :3107. Only Firebase sign-in is stubbed.
- `node tests/kitchen-purchasing/integration.local.mjs`: 13/13 real-backend steps. The depletion step checks:
  - Coordinator's Rúcula pilot through the BFF: observed 0.4, recipe use 0.32, expected 0.37, unexplained 0.03, 0.4 per day, 2 days of cover.
  - A recipe dated after the sales leaves expected/unexplained `null` (not 0).
  - Blank closing reads as unknown; explicit zeros read as confirmed none.
  - The `unidades` unit is preserved as-is.
  - A g-vs-kg mismatch raises `recipe_stock_unit_conflict`.
  - A duplicate item returns 400, and max+1 returns 400.
  - A history entry of `1.500` reads as 1.5.
  - The ledger revision is unchanged afterwards.
- `node tests/kitchen-purchasing/browser/depletion.mjs` (log in `browser-run.json`), REAL unless noted:
  - Inventory to results at 1440/430/390/375/320 with no horizontal overflow.
  - The ledger count sheet has nothing preselected.
  - A date change shows a draft-mismatch banner and a stale result, and blocks calculation.
  - "Siguen valiendo" reconfirms the draft; a picked count from another window still has to be re-picked.
  - MOCK: a delayed response arriving after an edit renders as "Resultado desactualizado".
  - MOCK: a catalog 502 shows a retry banner, keeps the draft, and makes no unit-drift claim.
  - No kitchen-stock write requests are sent from the UI.

## Files

| Screen | Files |
|---|---|
| Inventory (counts + ledger evidence) | `inventario-{1440,430,390,375,320}.png` |
| Backend results per ingredient | `resultado-{1440,430,390,375,320}.png` |
| Ledger count sheet | `conteo-libro-{1440,390}.png` |
| Window change: mismatch + stale | `fechas-cambiadas-390.png` |
| Late response | `respuesta-tardia-390.png` |
| Catalog failure | `falla-catalogo-390.png` |

## Design references

The Paper file has a page "Admin · Compras de cocina · Diseño 7 Dic" with an artboard "Depletion · R0 Referencias por componente". It holds the winner and alternatives per component:

- Count field: Shopify iOS (winner), Squarespace, Square.
- Evidence/history: Zendesk (winner), Shopify PO.
- Results: 7shifts (winner), AWS Budgets.

Rendered-screen Paper artboards and the user's production approval are still release-review gates. No production deploy is requested.
