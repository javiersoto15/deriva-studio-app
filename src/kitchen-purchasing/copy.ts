// Spanish copy keyed by backend codes. The UI switches on `code`, never on
// the English `error` text.
import { RECEIPT_ERROR_COPY } from "./receipts";
import { PurchasingRequestError } from "./client";
import type { Invoice, ReviewState } from "./types";

export const ERROR_COPY: Record<string, string> = {
  // transport / auth
  session_expired: "Tu sesión expiró. Vuelve a entrar.",
  missing_bearer: "Tu sesión expiró. Vuelve a entrar.",
  forbidden: "Tu cuenta no tiene permiso para compras de cocina. Pídelo a la encargada.",
  network_error: "No pudimos conectar. Revisa la conexión.",
  backend_busy: "Compras está ocupado procesando otro archivo. Reintenta en unos segundos.",
  purchasing_backend_timeout: "Compras tardó demasiado en responder.",
  purchasing_backend_unavailable: "No pudimos conectar con compras.",
  response_interrupted: "La respuesta llegó incompleta.",
  invalid_response: "La respuesta no se pudo leer.",
  upload_too_large: "El archivo supera el límite de 4 MB.",
  payload_too_large: "El archivo supera el límite de carga.",
  unsupported_media_type: "Sube un XML o un PDF.",
  not_found: "No encontramos ese registro.",
  // invoices
  duplicate_source: "Este archivo ya está cargado.",
  duplicate_invoice: "Esta factura (proveedor y folio) ya está cargada.",
  invoice_revision: "Alguien guardó esta factura mientras revisabas.",
  settings_revision: "Cambió el modo de stock de compras. Revisa la aprobación otra vez.",
  stock_revision_changed: "El stock de este ingrediente cambió desde tu revisión. Elige otra vez cómo recibirlo.",
  receipt_count_overlap: "Hay un conteo físico posterior a la recepción. Decide si la entrega ya estaba contada.",
  physical_count_required: "Este ingrediente necesita un conteo físico antes de sumar la entrega.",
  possible_existing_receipt: "Parece que esta entrega ya se registró en stock. Elige qué hacer.",
  movement_already_linked: "Ese movimiento ya está vinculado a otra factura.",
  request_reused: "La aprobación cambió desde el último intento. Confírmala de nuevo.",
  receiving_evidence_required: "Falta registrar cuándo llegó y cómo se recibe.",
  receipt_evidence_required: "Agrega una nota de recepción para sumar al stock.",
  receipt_quantity_or_time_invalid: "La cantidad recibida o la hora de llegada no son válidas.",
  review_required: "Revisa todas las líneas antes de aprobar.",
  invalid_review_state: "La factura no está lista para esta acción.",
  invalid_invoice_header: "Revisa proveedor, RUT, folio, tipo de documento y fecha.",
  invalid_supplier_rut: "El RUT del proveedor no es válido.",
  invoice_total_mismatch: "Neto + IVA + exento no suma el total, o las líneas no suman el neto.",
  credit_original_invoice_required: "Una nota de crédito necesita la factura original.",
  credit_original_line_required: "Cada línea de la nota de crédito necesita su línea original y recibido 0.",
  exempt_document: "Una factura exenta solo puede tener líneas exentas.",
  extracted_lines_required: "Decide cada línea del XML: confirmar, modificar o excluir.",
  extracted_line_required: "Decide cada línea leída: confirmar, modificar o excluir.",
  invalid_invoice_line: "Revisa descripción y monto de esta línea.",
  invalid_line_decision: "Elige confirmar, modificar o excluir.",
  exclusion_reason_required: "Explica por qué se excluye esta línea.",
  ingredient_and_unit_required: "Elige el ingrediente y su unidad de stock.",
  cost_basis_required: "Elige la base de costo y el costo de la línea.",
  cost_difference_requires_evidence: "El costo difiere del monto facturado: agrega el motivo.",
  positive_invoiced_quantity_required: "La cantidad facturada debe ser mayor que 0.",
  received_quantity_required: "Ingresa la cantidad recibida (0 si no llegó).",
  receipt_difference_requires_evidence: "Lo recibido difiere de lo facturado: agrega el motivo.",
  invalid_conversion: "La conversión debe ser un número mayor que 0.",
  mapping_revision_and_purchase_unit_required: "Para recordar el mapeo falta la unidad de compra.",
  missing_extracted_values: "Faltan valores leídos en esta línea.",
  official_amount_or_tax_mismatch: "El monto o la exención no coincide con el documento. Usa “modificar” y explica.",
  invoiced_quantity_invalid: "La cantidad facturada en unidad de stock no es válida.",
  purchase_conversion_mismatch: "Cantidad × conversión no da la cantidad en unidad de stock.",
  measured_quantity_evidence_required: "Sin conversión fija, anota el peso o medida de esta entrega.",
  document_adjustment_missing: "El documento no trae ajustes; deja los ajustes en 0.",
  document_adjustment_evidence_required: "Este documento trae ajustes o montos brutos: explica el ajuste.",
  ocr_values_require_verification: "Verifica los valores dudosos de la lectura antes de guardar.",
  invoice_lines_unrecognized: "No reconocimos líneas en este documento.",
  extraction_timeout: "La lectura del PDF tardó demasiado. Puedes completar las líneas a mano.",
  invalid_document: "No pudimos leer el documento. Sube el XML o un PDF legible.",
  invoice_read_auth: "Tu cuenta no puede ver esta factura.",
  // recipes and portion
  recipe_stock_unit_conflict: "La unidad no coincide con la unidad de stock del ingrediente.",
  // sales
  duplicate_sales_import: "Este archivo ya está importado.",
  invalid_sales_export: "No parece la exportación detallada de SumUp.",
  invalid_sales_export_row: "No parece la exportación detallada de SumUp.",
  invalid_sales_mapping: "Hay un grupo asignado dos veces o con datos de más.",
  invalid_sales_mapping_scope: "Elige Carta, Ejecutivo o Excluir.",
  menu_item_required: "Para Carta elige el plato.",
  sales_mapping_required: "Asigna todos los grupos antes de guardar.",
  sales_import_revision: "Alguien guardó esta revisión antes que tú.",
  sales_import_review_required: "Guarda la revisión de ventas antes de usarla en contribución.",
  invalid_sales_evidence: "Revisa la evidencia de esta fila.",
  tip_cannot_be_mapped: "Las propinas no se asignan.",
  excluded_sale_has_evidence: "Un grupo excluido no lleva evidencia por fila.",
  sale_has_refund_evidence: "Una venta no lleva datos de reembolso.",
  refund_has_choices: "Un reembolso no lleva elecciones del Ejecutivo.",
  refund_exceeds_original_net: "El reembolso supera el neto de la venta vinculada.",
  refund_exceeds_original_quantity: "El reembolso supera las unidades de la venta vinculada.",
  refund_original_product_mismatch: "La venta vinculada es de otro plato o alcance.",
  refund_original_required_or_invalid: "“No se sirvió” necesita una venta original del mismo día o anterior.",
  unknown_sales_row_or_product: "La revisión trae una fila o grupo que no está en el archivo.",
  report_outside_sales_import: "Las fechas quedan fuera del archivo de ventas.",
  provide_raw_sales_or_import: "Elige una importación revisada.",
  variable_fees_unavailable: "Faltan comisiones variables.",
};

export const SALES_ROW_FIELDS: Record<string, string> = {
  Fecha: "Fecha",
  Tipo: "Tipo",
  Cantidad: "Cantidad",
  "Descripción": "Descripción",
  "Categoría": "Categoría",
  SKU: "SKU",
  Moneda: "Moneda",
  "Precio (Bruto)": "Precio (Bruto)",
  "Precio (Neto)": "Precio (Neto)",
  IVA: "IVA",
  CSV: "archivo",
};

/** Spanish message for any thrown value; anchors line/field when present. */
export function errorMessage(e: unknown): string {
  if (!(e instanceof PurchasingRequestError))
    return "No pudimos completar la solicitud. Revisa la conexión e inténtalo de nuevo.";
  const base = ERROR_COPY[e.code] ?? RECEIPT_ERROR_COPY[e.code];
  if (e.code === "invalid_sales_export_row" && e.problem) {
    const field = e.problem.field ? SALES_ROW_FIELDS[e.problem.field] ?? e.problem.field : null;
    const line = e.problem.line_number;
    const where = [line ? `fila ${line}` : null, field ? `columna “${field}”` : null].filter(Boolean).join(", ");
    return where ? `${base} Revisa ${where}.` : base!;
  }
  if (base) {
    const line = e.problem?.line_number;
    return line && !/fila|línea/.test(base) ? `Línea ${line}: ${base}` : base;
  }
  if (e.status === 400) return "Revisa los datos. No se guardó el cambio.";
  if (e.status === 409) return "Alguien cambió este registro. Recarga antes de seguir.";
  return "No pudimos completar la solicitud. Revisa la conexión e inténtalo de nuevo.";
}

export const GAP_LABELS: Record<string, string> = {
  recipe_missing: "Falta receta",
  executive_choices_missing: "Falta elección del Ejecutivo",
  ingredient_price_missing: "Falta precio de ingrediente",
  refund_disposition_unknown: "Reembolso sin saber si se sirvió",
  refund_original_missing: "Reembolso sin venta original",
  sale_mapping_missing: "Venta sin asignar",
  service_days_missing: "Faltan días de servicio",
  stock_observation_missing: "Falta conteo físico",
  stock_balance_or_movement_missing: "Falta saldo o movimiento de stock",
  internal_use_or_waste_missing: "Falta merma o consumo interno",
  recipe_stock_unit_conflict: "Receta y stock en distinta unidad",
  negative_observed_depletion: "Consumo observado negativo",
  variable_fees_unavailable: "Comisiones variables sin verificar",
};

export const EXTRACTION_WARNINGS: Record<string, string> = {
  pdf_unreadable: "No pudimos leer el PDF. Completa la factura a mano o sube el XML.",
  scan_pages_unreadable: "Algunas páginas escaneadas no se pudieron leer.",
  page_limit_reached: "Solo leímos las primeras páginas.",
  embedded_text_unavailable: "El PDF no trae texto; se leyó con OCR.",
  pdf_some_rows_unreadable: "Algunas filas no se pudieron leer. Agrégalas con “+ Agregar línea”.",
  pdf_some_amounts_uncertain: "Algunos montos quedaron dudosos. Verifícalos.",
  pdf_no_item_rows: "No encontramos filas de productos. Agrégalas a mano.",
  pdf_line_limit_reached: "El PDF tiene más líneas de las que leemos. Revisa contra el original.",
  pdf_line_totals_unreconciled: "Las líneas leídas no suman el neto.",
  pdf_document_totals_unreconciled: "Neto, IVA y total leídos no cuadran.",
  pdf_multiple_invoice_identities: "El PDF parece tener más de una factura. Sube una por archivo.",
};

/** Header field → warning code for dashed "¿dudoso?" markers. */
export const HEADER_UNCERTAIN: Record<string, string> = {
  supplier_rut: "pdf_supplier_rut_uncertain",
  supplier_name: "pdf_supplier_name_uncertain",
  folio: "pdf_folio_uncertain",
  issue_date: "pdf_issue_date_uncertain",
  document_type: "pdf_document_type_uncertain",
  net_clp: "pdf_net_clp_uncertain",
  iva_clp: "pdf_iva_clp_uncertain",
  exempt_clp: "pdf_exempt_clp_uncertain",
  total_clp: "pdf_total_clp_uncertain",
};

export type Chip = { label: string; tone: "blocking" | "attention" | "ok" | "done" | "muted" };

/** Server-owned review state → display chip (handoff §3). */
export function stateChip(invoice: Pick<Invoice, "review_state" | "lines_pending" | "lines_blocking" | "kind" | "extraction_status">): Chip {
  const pending = invoice.lines_pending ?? 0;
  const blocking = invoice.lines_blocking ?? 0;
  const lineas = (n: number) => `${n} ${n === 1 ? "línea" : "líneas"}`;
  switch (invoice.review_state as ReviewState | undefined) {
    case "ready":
      return { label: "Lista para aprobar", tone: "ok" };
    case "approved_synced":
      return { label: "Aprobada · stock sumado", tone: "done" };
    case "approved_unsynced":
      return { label: "Aprobada · sin stock", tone: "muted" };
    case "credit_linked":
      return { label: "Nota de crédito · solo precio", tone: "muted" };
    case "needs_review":
    default:
      if (blocking > 0) return { label: `Bloqueada · ${lineas(blocking)}`, tone: "blocking" };
      if (invoice.kind === "pdf" && (invoice.extraction_status === "partial" || invoice.extraction_status === "needs_review"))
        return { label: "Revisar lectura", tone: "attention" };
      return { label: pending > 0 ? `Por revisar · ${lineas(pending)}` : "Por revisar", tone: "attention" };
  }
}

export const DOCUMENT_TYPES: Record<string, string> = {
  "33": "Factura",
  "34": "Factura exenta",
  "61": "Nota de crédito",
};
