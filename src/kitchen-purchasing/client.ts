"use client";
// Thin client for /api/kitchen-purchasing/*. The Next route handlers forward
// the Firebase bearer to fixed backend routes; every business rule, role check
// and stock control stays on the backend. This file only transports and
// classifies outcomes.
import { getFirebaseAuth } from "../auth/firebase";
import { normalizeHistory } from "../kitchen-stock/model";
import type {
  ContributionInput,
  CostBasis,
  CostTimeline,
  MenuCostSnapshot,
  ContributionReport,
  ExecutiveCourseName,
  Ingredient,
  Invoice,
  InvoiceApproval,
  InvoiceReview,
  MenuItemOption,
  PortionInput,
  PortionPreview,
  Problem,
  PurchaseMapping,
  PurchasePrice,
  Receipt,
  ReceiptCandidates,
  ReceiptList,
  Recipe,
  RecipeImpact,
  RecipeInput,
  ReviewState,
  SalesImport,
  SalesReview,
  Settings,
  SettingsUpdate,
} from "./types";
import { COURSES } from "./types";

export const API_BASE = "/api/kitchen-purchasing";

export class PurchasingRequestError extends Error {
  constructor(
    /** null when no HTTP response arrived (network drop, timeout). */
    public status: number | null,
    public code: string,
    public problem: Partial<Problem> | null,
    /** True when the server may have applied the write; retry the SAME request. */
    public ambiguous: boolean,
  ) {
    super(code);
    this.name = "PurchasingRequestError";
  }
}

type Parse<T> = (body: unknown) => T;
const asIs = <T>(b: unknown) => b as T;

async function bearer(): Promise<string> {
  let token: string | undefined;
  try {
    token = await getFirebaseAuth().currentUser?.getIdToken();
  } catch {
    throw new PurchasingRequestError(401, "session_expired", null, false);
  }
  if (!token) throw new PurchasingRequestError(401, "session_expired", null, false);
  return token;
}

function classify(status: number, body: unknown, write: boolean): PurchasingRequestError {
  const problem =
    body && typeof body === "object" ? (body as Partial<Problem>) : null;
  const code =
    typeof problem?.code === "string" && problem.code
      ? problem.code
      : status === 413
        ? "payload_too_large"
        : status === 401
          ? "session_expired"
          : status === 403
            ? "forbidden"
            : status === 404
              ? "not_found"
              : status === 503
                ? "backend_busy"
                : "request_failed";
  // 5xx, 408 and 429 on a write leave the outcome unknown; proxy 502/504
  // never reached or never heard back from the backend.
  const ambiguous = write && (status >= 500 || status === 408 || status === 429);
  return new PurchasingRequestError(status, code, problem, ambiguous);
}

export async function request<T>(
  path: string,
  init: RequestInit & { timeoutMs?: number; base?: string } = {},
  parse: Parse<T> = asIs,
): Promise<T> {
  const token = await bearer();
  const method = (init.method ?? "GET").toUpperCase();
  const write = method !== "GET";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 20_000);
  let response: Response;
  try {
    const { base = API_BASE, timeoutMs: _t, ...rest } = init;
    void _t;
    response = await fetch(base + path, {
      ...rest,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...init.headers,
      },
    });
  } catch {
    clearTimeout(timer);
    throw new PurchasingRequestError(null, "network_error", null, write);
  }
  try {
    let body: unknown = null;
    const text = await response.text();
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        if (!response.ok) throw classify(response.status, null, write);
        throw new PurchasingRequestError(response.status, "invalid_response", null, write);
      }
    }
    if (!response.ok) throw classify(response.status, body, write);
    try {
      return parse(body);
    } catch {
      throw new PurchasingRequestError(response.status, "invalid_response", null, write);
    }
  } catch (e) {
    if (e instanceof PurchasingRequestError) throw e;
    // Body stream cut mid-way (e.g. platform response limit): outcome unknown.
    throw new PurchasingRequestError(response.status, "response_interrupted", null, write);
  } finally {
    clearTimeout(timer);
  }
}

const json = (method: string, payload: unknown, timeoutMs?: number) => ({
  method,
  timeoutMs,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});
const id = encodeURIComponent;

export type InvoiceListQuery = {
  review_state?: ReviewState;
  supplier_rut?: string;
  before?: string;
  limit?: number;
};

export const purchasingAPI = {
  // Invoices
  listInvoices: (q: InvoiceListQuery = {}) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(q))
      if (v !== undefined && v !== "") params.set(k, String(v));
    const qs = params.toString();
    return request<{ invoices: Invoice[] }>(`/invoices${qs ? "?" + qs : ""}`);
  },
  uploadInvoice: (file: Blob, contentType: string) =>
    request<Invoice>("/invoices", {
      method: "POST",
      timeoutMs: 60_000,
      headers: { "Content-Type": contentType },
      body: file,
    }),
  getInvoice: (invoiceId: string) => request<Invoice>(`/invoices/${id(invoiceId)}`),
  reviewInvoice: (invoiceId: string, review: InvoiceReview) =>
    request<Invoice>(`/invoices/${id(invoiceId)}`, json("PATCH", review)),
  approveInvoice: (invoiceId: string, approval: InvoiceApproval) =>
    request<Invoice>(`/invoices/${id(invoiceId)}/approve`, json("POST", approval, 30_000)),
  costImpact: (invoiceId: string, serviceDate?: string) =>
    request<{ impacts: RecipeImpact[] }>(
      `/invoices/${id(invoiceId)}/cost-impact${serviceDate ? "?service_date=" + serviceDate : ""}`,
    ),
  /** Authenticated original as a Blob (PDF or XML) for an in-page preview. */
  invoiceSource: async (invoiceId: string): Promise<Blob> => {
    const token = await bearer();
    let r: Response;
    try {
      r = await fetch(`${API_BASE}/invoices/${id(invoiceId)}/source?disposition=inline`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      throw new PurchasingRequestError(null, "network_error", null, false);
    }
    if (!r.ok) {
      let body: unknown = null;
      try {
        body = await r.json();
      } catch {}
      throw classify(r.status, body, false);
    }
    return r.blob();
  },
  // Settings
  getSettings: () => request<Settings>("/settings"),
  updateSettings: (update: SettingsUpdate) => request<Settings>("/settings", json("PATCH", update)),
  // Ingredients
  purchasePrices: (itemId: string) =>
    request<{ prices: PurchasePrice[] }>(`/ingredients/${id(itemId)}/purchase-prices`),
  purchaseMappings: (itemId: string) =>
    request<{ mappings?: PurchaseMapping[] }>(`/ingredients/${id(itemId)}/purchase-mappings`),
  receiptCandidates: (itemId: string, q: { received_at?: string; quantity?: string; limit?: number }) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "") params.set(k, String(v));
    return request<ReceiptCandidates>(`/ingredients/${id(itemId)}/receipt-candidates?${params}`);
  },
  // Kitchen deliveries (read-only here; kitchen records them in Stock de cocina).
  receipts: (before?: string, limit = 50) =>
    request<ReceiptList>(`/receipts?limit=${limit}${before ? "&before=" + id(before) : ""}`, { base: "/api/kitchen-stock" }),
  receipt: (receiptId: string) => request<Receipt>(`/receipts/${id(receiptId)}`, { base: "/api/kitchen-stock" }),
  // Recipes and portions
  listRecipes: (serviceDate: string) =>
    request<{ recipes: Recipe[] }>(`/recipes?service_date=${serviceDate}`),
  createRecipe: (input: RecipeInput) => request<Recipe>("/recipes", json("POST", input)),
  portionPreview: (input: PortionInput) =>
    request<PortionPreview>("/recipes/portion-preview", json("POST", input)),
  // Sales
  listSalesImports: () => request<{ imports: SalesImport[] }>("/sales-imports"),
  uploadSalesCSV: (file: Blob) =>
    request<SalesImport>("/sales-imports", {
      method: "POST",
      timeoutMs: 60_000,
      headers: { "Content-Type": "text/csv" },
      body: file,
    }),
  getSalesImport: (importId: string) =>
    request<SalesImport>(`/sales-imports/${id(importId)}`, { timeoutMs: 30_000 }),
  reviewSalesImport: (importId: string, review: SalesReview) =>
    request<SalesImport>(`/sales-imports/${id(importId)}/review`, json("PUT", review, 30_000)),
  // Reports
  contribution: (input: ContributionInput) =>
    request<ContributionReport>("/reports/contribution", json("POST", input, 30_000)),
  // Read-only ledger evidence for depletion (kitchen-stock BFF; never writes).
  stockHistory: (itemId: string, beforeRevision?: number) =>
    request(
      `/items/${id(itemId)}/history?limit=100${beforeRevision ? `&before_revision=${beforeRevision}` : ""}`,
      { base: "/api/kitchen-stock" },
      (b) => normalizeHistory(b),
    ),
  // Costos de carta (read-only)
  costsMenu: (q: { service_date?: string; as_of?: string } = {}) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v) params.set(k, v);
    const qs = params.toString();
    return request<MenuCostSnapshot>(`/costs/menu${qs ? `?${qs}` : ""}`, { timeoutMs: 30_000 });
  },
  costTimeline: (menuItemId: string, from: string, to: string, basis: CostBasis = "fixed") =>
    request<CostTimeline>(
      `/costs/menu-items/${id(menuItemId)}/timeline?${new URLSearchParams({ from, to, basis })}`,
      { timeoutMs: 30_000 },
    ),
  // Read-only pickers
  ingredients: () =>
    request("/catalog/ingredients", {}, (b) =>
      ((b as { items?: { id: string; name: string; unit: string | null }[] }).items ?? []).map(
        (x): Ingredient => ({ id: x.id, name: x.name, unit: x.unit ?? null }),
      ),
    ),
  menuItems: () =>
    request("/catalog/menu", {}, (b) =>
      ((b as { items?: Record<string, unknown>[] }).items ?? [])
        .filter((x) => typeof x.id === "string" && typeof x.name === "string")
        .map(
          (x): MenuItemOption => ({
            id: x.id as string,
            name: x.name as string,
            section: typeof x.section_label === "string" ? x.section_label : undefined,
            price_clp: typeof x.price_clp === "number" ? x.price_clp : undefined,
            category: typeof x.category_id === "string" ? x.category_id : undefined,
          }),
        ),
    ),
  executiveCourses: (date: string) =>
    request(`/catalog/menu-ejecutivo?date=${date}`, {}, (b) => {
      const body = b as { published?: boolean; source?: string; menu?: { courses?: { id: string; name: string }[] } };
      // Only a published, date-specific edition names that day's dishes. A
      // feriado is unpublished, and fallback_default reports published:true
      // while carrying the generic default menu: neither offers options.
      if (body.published === false || (body.source !== undefined && body.source !== "date_specific")) return [];
      const courses = body.menu?.courses ?? [];
      const valid = new Set(COURSES.map((c) => c.id as string));
      return courses
        .filter((c) => valid.has(c.id) && typeof c.name === "string")
        .map((c): ExecutiveCourseName => ({ course: c.id as ExecutiveCourseName["course"], name: c.name }));
    }),
};
export type PurchasingAPI = typeof purchasingAPI;
