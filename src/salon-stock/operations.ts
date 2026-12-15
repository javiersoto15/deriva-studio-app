import {
  normalizeItem,
  normalizeMovement,
  normalizeName,
  parseQuantity,
} from "./model";
import type { Movement, SalonItem } from "./types";

/* Typed DTOs for /admin/salon-stock operations (backend internal/salonstock/operations.go). */

export type StockObservation = {
  id: string;
  item_id: string;
  quantity: string;
  observed_at: string;
  revision: number;
  can_correct: boolean;
};
export type ProductLink = {
  source_item_id: string;
  destination_item_id: string;
};
export type OperationsSnapshot = {
  items: SalonItem[];
  links: ProductLink[];
  observations: StockObservation[];
  can_confirm_links: boolean;
};
export type CountStatus = "ok" | "no_baseline" | "discrepancy";
export type CountResult = {
  item: SalonItem;
  observation: StockObservation;
  previous_observation: StockObservation | null;
  movements: Movement[];
  net_out: string | null;
  status: CountStatus;
};
export type OperationResult = {
  replayed: boolean;
  transfer_id: string | null;
  /** Refill commits: one transfer UUID per row, in input order. */
  transfer_ids: string[];
  counts: CountResult[];
  items: SalonItem[];
  movements: Movement[];
  link: ProductLink | null;
};

export type CountRow = {
  item_id: string;
  quantity: string;
  expected_revision: number;
};
export type CountPayload = { request_id: string; rows: CountRow[] };
export type CorrectionPayload = {
  request_id: string;
  observation_id: string;
  quantity: string;
  expected_revision: number;
  reason: string;
};
export type LinkPayload = {
  request_id: string;
  source_item_id: string;
  destination_item_id: string;
};
export type TransferPayload = {
  request_id: string;
  source_item_id: string;
  destination_item_id: string;
  quantity: string;
  expected_source_revision: number;
  expected_destination_revision: number;
};
/** One fridge refill: count what is left, then move `quantity` from Bodega. */
export type TransferRefillRow = {
  source_item_id: string;
  destination_item_id: string;
  expected_source_revision: number;
  expected_destination_revision: number;
  before_quantity: string;
  quantity: string;
};
/** A fridge count with nothing brought from Bodega (also for unlinked items). */
export type CountOnlyRefillRow = {
  count_only: true;
  destination_item_id: string;
  expected_destination_revision: number;
  before_quantity: string;
};
export type RefillRow = TransferRefillRow | CountOnlyRefillRow;
export const isCountOnly = (row: RefillRow): row is CountOnlyRefillRow =>
  "count_only" in row && row.count_only === true;
export type RefillPayload = { request_id: string; rows: RefillRow[] };
export const MAX_REFILL_ROWS = 50;
export type ReceiptPayload = {
  request_id: string;
  item_id: string;
  quantity: string;
  expected_revision: number;
  document_reference: string;
};

const ID = /^salon_[A-Za-z0-9_-]{1,100}$/;
function object(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v))
    throw Error("Invalid salon operations response");
  return v as Record<string, unknown>;
}
const revision = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;
const signedQuantity = (v: unknown) =>
  typeof v === "string" &&
  parseQuantity(v.startsWith("-") ? v.slice(1) : v) !== null;

export function normalizeStockObservation(
  v: unknown,
  preview = false,
): StockObservation {
  const x = object(v);
  if (
    typeof x.id !== "string" ||
    (!preview && !x.id) ||
    typeof x.item_id !== "string" ||
    !ID.test(x.item_id) ||
    typeof x.quantity !== "string" ||
    parseQuantity(x.quantity) === null ||
    typeof x.observed_at !== "string" ||
    !Number.isFinite(Date.parse(x.observed_at)) ||
    !revision(x.revision) ||
    typeof x.can_correct !== "boolean"
  )
    throw Error("Invalid stock observation");
  return x as StockObservation;
}
function normalizeLink(v: unknown): ProductLink {
  const x = object(v);
  if (
    typeof x.source_item_id !== "string" ||
    !ID.test(x.source_item_id) ||
    typeof x.destination_item_id !== "string" ||
    !ID.test(x.destination_item_id) ||
    x.source_item_id === x.destination_item_id
  )
    throw Error("Invalid product link");
  return {
    source_item_id: x.source_item_id,
    destination_item_id: x.destination_item_id,
  };
}
export function normalizeOperations(v: unknown): OperationsSnapshot {
  const x = object(v);
  if (
    !Array.isArray(x.items) ||
    !Array.isArray(x.links) ||
    !Array.isArray(x.observations) ||
    typeof x.can_confirm_links !== "boolean"
  )
    throw Error("Invalid salon operations snapshot");
  return {
    items: x.items.map(normalizeItem),
    links: x.links.map(normalizeLink),
    observations: x.observations.map((o) => normalizeStockObservation(o)),
    can_confirm_links: x.can_confirm_links,
  };
}
function normalizeCount(v: unknown, preview: boolean): CountResult {
  const x = object(v);
  const item = normalizeItem(x.item);
  const observation = normalizeStockObservation(x.observation, preview);
  const previous =
    x.previous_observation === null || x.previous_observation === undefined
      ? null
      : normalizeStockObservation(x.previous_observation);
  if (
    !Array.isArray(x.movements) ||
    !["ok", "no_baseline", "discrepancy"].includes(String(x.status)) ||
    (x.net_out !== null && !signedQuantity(x.net_out)) ||
    observation.item_id !== item.id ||
    (x.status === "no_baseline" && (previous !== null || x.net_out !== null)) ||
    (x.status !== "no_baseline" && previous === null) ||
    (x.status === "ok" && (x.net_out === null || String(x.net_out).startsWith("-")))
  )
    throw Error("Invalid count result");
  return {
    item,
    observation,
    previous_observation: previous,
    movements: x.movements.map(normalizeMovement),
    net_out: x.net_out as string | null,
    status: x.status as CountStatus,
  };
}
export function normalizeOperationResult(
  v: unknown,
  preview = false,
): OperationResult {
  const x = object(v);
  if (typeof x.replayed !== "boolean" || (preview && x.replayed))
    throw Error("Invalid operation result");
  const list = (k: string) => {
    const value = x[k];
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) throw Error("Invalid operation result");
    return value;
  };
  return {
    replayed: x.replayed,
    transfer_id:
      typeof x.transfer_id === "string" && x.transfer_id ? x.transfer_id : null,
    transfer_ids: list("transfer_ids").map((t) => {
      if (typeof t !== "string" || !t) throw Error("Invalid operation result");
      return t;
    }),
    counts: list("counts").map((c) => normalizeCount(c, preview)),
    items: list("items").map(normalizeItem),
    movements: list("movements").map(normalizeMovement),
    link:
      x.link === undefined || x.link === null ? null : normalizeLink(x.link),
  };
}

/**
 * Refill results are flattened in input order: counts[] has one entry per row;
 * items[] has [fridge] for a count-only row and [Bodega, fridge] for a transfer
 * row. A preview carries blank observation ids and no movements or transfer
 * ids; a commit carries [fridge_count] or [fridge_count, transfer_out,
 * transfer_in] per row and one transfer id per transfer row (omitted if none).
 */
export function refillItemSlots(rows: RefillRow[]): { source: number | null; fridge: number }[] {
  let at = 0;
  return rows.map((row) => {
    if (isCountOnly(row)) return { source: null, fridge: at++ };
    const slot = { source: at, fridge: at + 1 };
    at += 2;
    return slot;
  });
}
export function normalizeRefillResult(
  v: unknown,
  rows: RefillRow[],
  preview: boolean,
): OperationResult {
  const r = normalizeOperationResult(v, preview);
  const fail = () => {
    throw Error("Invalid refill result");
  };
  const slots = refillItemSlots(rows);
  const transfers = rows.filter((row) => !isCountOnly(row)).length;
  const itemCount = rows.length + transfers;
  if (r.counts.length !== rows.length || r.items.length !== itemCount) fail();
  rows.forEach((row, i) => {
    const c = r.counts[i];
    const slot = slots[i];
    if (
      c.item.id !== row.destination_item_id ||
      r.items[slot.fridge].id !== row.destination_item_id ||
      (!isCountOnly(row) && r.items[slot.source!].id !== row.source_item_id) ||
      (preview && (c.observation.id !== "" || c.observation.can_correct))
    )
      fail();
  });
  if (preview) {
    if (r.movements.length || r.transfer_ids.length) fail();
  } else if (!r.replayed || r.movements.length || r.transfer_ids.length) {
    // A replay may echo the stored result; when it carries movements they must be complete.
    if (
      r.transfer_ids.length !== transfers ||
      new Set(r.transfer_ids).size !== transfers ||
      r.movements.length !== rows.length + 2 * transfers
    )
      fail();
    let at = 0;
    rows.forEach((row) => {
      const count = r.movements[at++];
      if (count.kind !== "fridge_count" || count.item_id !== row.destination_item_id)
        fail();
      if (isCountOnly(row)) return;
      const out = r.movements[at++],
        inn = r.movements[at++];
      if (
        out.kind !== "transfer_out" ||
        inn.kind !== "transfer_in" ||
        out.item_id !== row.source_item_id ||
        inn.item_id !== row.destination_item_id
      )
        fail();
    });
  }
  return r;
}

/**
 * Items to install locally when the post-confirm refresh fails. A refill's
 * counts[].item is the fridge at the pre-refill observation; installing it
 * would overwrite the final balance, so refills (and their replays) use only
 * result.items. Other operations also install their counted items.
 */
export function confirmedItems(
  kind: string,
  result: OperationResult,
): SalonItem[] {
  if (kind === "refill") return result.items;
  return [...result.items, ...result.counts.map((c) => c.item)];
}

/* ── Pure helpers used by the views ─────────────────────────────── */

/** Latest observation per item from a latest-first list. */
export function latestObservations(
  observations: StockObservation[],
): Map<string, StockObservation> {
  const out = new Map<string, StockObservation>();
  for (const o of observations) {
    const known = out.get(o.item_id);
    if (!known || Date.parse(o.observed_at) > Date.parse(known.observed_at))
      out.set(o.item_id, o);
  }
  return out;
}

/** Build count rows only for explicitly entered fields; blank = not counted, "0" is a count. */
export function buildCountRows(
  drafts: Record<string, string>,
  items: SalonItem[],
): { rows: CountRow[]; invalid: string[] } {
  const rows: CountRow[] = [],
    invalid: string[] = [];
  for (const item of items) {
    if (item.location !== "fridge") continue;
    const raw = drafts[item.id];
    if (raw === undefined || raw.trim() === "") continue;
    const q = parseQuantity(raw);
    if (q === null) invalid.push(item.id);
    else
      rows.push({
        item_id: item.id,
        quantity: q,
        expected_revision: item.revision,
      });
  }
  rows.sort((a, b) => (a.item_id < b.item_id ? -1 : 1));
  return { rows, invalid };
}

/** Confirmed destinations for a Bodega item, fridge first then cleaning. */
export function linkedDestinations(
  source: SalonItem,
  items: SalonItem[],
  links: ProductLink[],
): SalonItem[] {
  const ids = new Set(
    links
      .filter((l) => l.source_item_id === source.id)
      .map((l) => l.destination_item_id),
  );
  return items
    .filter(
      (i) =>
        ids.has(i.id) && (i.location === "fridge" || i.location === "cleaning"),
    )
    .sort((a, b) =>
      a.location === b.location
        ? a.name.localeCompare(b.name, "es")
        : a.location === "fridge"
          ? -1
          : 1,
    );
}

/** Mirrors backend ValidatePair: units equal ignoring case (both blank also match). */
const sameUnit = (a: SalonItem, b: SalonItem) =>
  (a.unit ?? "").trim().toLowerCase() === (b.unit ?? "").trim().toLowerCase();

/* ── Shared product identity + link exceptions ─────────────────── */

/** Locations an item may share a product with: Bodega feeds fridge and cleaning. */
export function compatibleLocations(location: SalonItem["location"]) {
  return location === "storage"
    ? (["fridge", "cleaning"] as const)
    : (["storage"] as const);
}

/** The item already holding `productId` in `location`, if any. */
export function productInLocation(
  items: SalonItem[],
  productId: string,
  location: SalonItem["location"],
): SalonItem | null {
  return (
    items.find((i) => i.product_id === productId && i.location === location) ??
    null
  );
}

/**
 * Existing products (items with a product_id) in locations compatible with
 * `location` whose name contains the typed text. The person picks one
 * explicitly; nothing is preselected. Products already in `location` are left out.
 */
export function productMatches(
  items: SalonItem[],
  location: SalonItem["location"],
  query: string,
): SalonItem[] {
  const q = normalizeName(query);
  if (q.length < 2) return [];
  const allowed: readonly string[] = compatibleLocations(location);
  const seen = new Set<string>();
  return items
    .filter(
      (i) =>
        i.product_id &&
        (i.unit ?? "").trim() !== "" &&
        allowed.includes(i.location) &&
        normalizeName(i.name).includes(q) &&
        !productInLocation(items, i.product_id, location),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "es"))
    .filter((i) => (seen.has(i.product_id!) ? false : (seen.add(i.product_id!), true)))
    .slice(0, 6);
}

/** Fridge and cleaning items with no confirmed Bodega source: the manager exception queue. */
export function linkExceptions(
  items: SalonItem[],
  links: ProductLink[],
): SalonItem[] {
  const linked = new Set(links.map((l) => l.destination_item_id));
  return items
    .filter(
      (i) =>
        (i.location === "fridge" || i.location === "cleaning") &&
        !linked.has(i.id),
    )
    .sort((a, b) =>
      a.location === b.location
        ? a.name.localeCompare(b.name, "es")
        : a.location === "fridge"
          ? -1
          : 1,
    );
}

/**
 * Manual search for a link source: every Bodega item with the same unit that
 * does not already feed another item in the destination's location. No ranking
 * by name similarity; the list is alphabetical and filtered only by what is typed.
 */
export function linkSources(
  destination: SalonItem,
  items: SalonItem[],
  links: ProductLink[],
  query: string,
): { compatible: SalonItem[]; matches: SalonItem[] } {
  const byId = new Map(items.map((i) => [i.id, i]));
  const busy = new Set(
    links
      .filter(
        (l) =>
          l.destination_item_id !== destination.id &&
          byId.get(l.destination_item_id)?.location === destination.location,
      )
      .map((l) => l.source_item_id),
  );
  // /links needs the same non-empty unit and the same package note.
  const hasUnit = (destination.unit ?? "").trim() !== "";
  // Backend rule: exact trimmed package notes (case-sensitive; absent ≠ present).
  const notes = (a: SalonItem, b: SalonItem) =>
    (a.package_note ?? "").trim() === (b.package_note ?? "").trim();
  const compatible = items
    .filter(
      (i) =>
        hasUnit &&
        i.location === "storage" &&
        sameUnit(i, destination) &&
        notes(i, destination) &&
        !busy.has(i.id),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const q = normalizeName(query);
  return {
    compatible,
    matches: q
      ? compatible.filter((i) => normalizeName(i.name).includes(q))
      : compatible,
  };
}

function milli(v: string) {
  const [a, b = ""] = v.split(".");
  return Number(a) * 1000 + Number(b.padEnd(3, "0"));
}
function fromMilli(v: number) {
  const whole = Math.floor(v / 1000),
    frac = v % 1000;
  return frac ? `${whole}.${String(frac).padStart(3, "0").replace(/0+$/, "")}` : `${whole}`;
}

export type TransferCheck =
  | { ok: true; quantity: string; sourceAfter: string; destinationAfter: string | null }
  | { ok: false; reason: "invalid" | "unknown_source" | "insufficient"; available?: string };

/** Client pre-check; the server re-checks atomically. */
export function checkTransfer(
  source: SalonItem,
  destination: SalonItem,
  raw: string,
): TransferCheck {
  const q = parseQuantity(raw);
  if (q === null || q === "0") return { ok: false, reason: "invalid" };
  if (source.quantity === null) return { ok: false, reason: "unknown_source" };
  if (milli(source.quantity) < milli(q))
    return { ok: false, reason: "insufficient", available: source.quantity };
  return {
    ok: true,
    quantity: q,
    sourceAfter: fromMilli(milli(source.quantity) - milli(q)),
    destinationAfter:
      destination.quantity === null
        ? null
        : fromMilli(milli(destination.quantity) + milli(q)),
  };
}

export function addQuantity(before: string | null, raw: string): string | null {
  const q = parseQuantity(raw);
  if (q === null || before === null) return null;
  return fromMilli(milli(before) + milli(q));
}

/** Physical movements shown between two counts (corrections are not physical). */
export function refillTotal(movements: Movement[]): string {
  let total = 0;
  for (const m of movements)
    if (m.kind === "transfer_in") total += milli(m.amount);
  return fromMilli(total);
}

export function formatSigned(v: string | null): string {
  if (v === null) return "—";
  return (v.startsWith("-") ? "−" + v.slice(1) : v).replace(".", ",");
}

/* ── Contar y reponer: fridge count with optional refill from Bodega ── */

export type RefillDraft = {
  /**
   * Typed "Quedan". null = untouched: the field shows the saved fridge
   * balance, which only counts once confirmed or used by a refill.
   */
  before: string | null;
  quantity: string;
  /** Explicit "Sin cambios": the saved balance is today's count (0 included). */
  confirmed?: boolean;
  /** Saved balance the user saw when they confirmed it or refilled on it. */
  base?: string | null;
};
export type RefillDraftMap = Record<string, RefillDraft>;
/** A fridge item with its confirmed Bodega source, or null when unlinked (count only). */
export type RefillLine = { destination: SalonItem; source: SalonItem | null };

/** Every fridge item, linked or not, by category then name. */
export function refillLines(
  items: SalonItem[],
  links: ProductLink[],
): RefillLine[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const out: RefillLine[] = [];
  for (const destination of items) {
    if (destination.location !== "fridge") continue;
    const link = links.find((l) => l.destination_item_id === destination.id);
    const source = link ? byId.get(link.source_item_id) : undefined;
    out.push({
      destination,
      source: source && source.location === "storage" ? source : null,
    });
  }
  return out.sort(
    (a, b) =>
      a.destination.category_label.localeCompare(
        b.destination.category_label,
        "es",
      ) || a.destination.name.localeCompare(b.destination.name, "es"),
  );
}

/** Fridge items with no confirmed Bodega source: countable, never refillable. */
export function unlinkedFridgeItems(
  items: SalonItem[],
  links: ProductLink[],
): SalonItem[] {
  return refillLines(items, links)
    .filter((l) => !l.source)
    .map((l) => l.destination)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export type RefillCheck =
  | { state: "empty" }
  | { state: "missing_before" }
  | { state: "invalid_before" | "invalid_quantity" | "unknown_source" | "no_source" }
  | { state: "insufficient"; available: string }
  | { state: "count"; before: string }
  /** The saved balance changed since the user confirmed or refilled on it. */
  | { state: "stale_saved"; was: string | null; now: string | null }
  | {
      state: "ok";
      before: string;
      quantity: string;
      fridgeAfter: string;
      sourceAfter: string;
    };

/**
 * "Quedan" starts on the saved fridge balance (incl. the last refill). An
 * untouched row never counts, unless the user confirms it ("Sin cambios") or
 * brings a positive amount from Bodega, which then uses that saved balance.
 * A typed value always counts and accepts 0; a cleared one is blank, so a
 * refill on it asks for the count instead of reapplying the saved amount.
 * If the saved balance changes under a confirmed or refilled row, the row
 * stops until the user looks at it again. Client pre-check; the server
 * re-checks atomically.
 */
export function checkRefill(line: RefillLine, draft?: RefillDraft): RefillCheck {
  const rawQty = draft?.quantity.trim() ?? "";
  const typed = draft?.before ?? null;
  if (typed === null) {
    const saved = line.destination.quantity;
    const quantity = rawQty ? parseQuantity(rawQty) : null;
    const positive = quantity !== null && quantity !== "0";
    if (!draft?.confirmed && !positive)
      return rawQty && quantity === null
        ? { state: "invalid_quantity" }
        : { state: "empty" };
    const base = draft?.base === undefined ? saved : draft.base;
    if (base !== saved) return { state: "stale_saved", was: base, now: saved };
    if (saved === null) return { state: "missing_before" };
    return checkCounted(line, saved, rawQty);
  }
  const rawBefore = typed.trim();
  if (!rawBefore && !rawQty) return { state: "empty" };
  const before = rawBefore ? parseQuantity(rawBefore) : null;
  if (rawBefore && before === null) return { state: "invalid_before" };
  if (rawQty && parseQuantity(rawQty) === null) return { state: "invalid_quantity" };
  if (before === null) return { state: "missing_before" };
  return checkCounted(line, before, rawQty);
}

function checkCounted(line: RefillLine, before: string, rawQty: string): RefillCheck {
  const quantity = rawQty ? parseQuantity(rawQty) : null;
  if (rawQty && quantity === null) return { state: "invalid_quantity" };
  if (quantity === null || quantity === "0") return { state: "count", before };
  if (!line.source) return { state: "no_source" };
  const available = line.source.quantity;
  if (available === null) return { state: "unknown_source" };
  if (milli(available) < milli(quantity))
    return { state: "insufficient", available };
  return {
    state: "ok",
    before,
    quantity,
    fridgeAfter: fromMilli(milli(before) + milli(quantity)),
    sourceAfter: fromMilli(milli(available) - milli(quantity)),
  };
}

/** How the Quedan field reads for a row: drives the control and styling. */
export type QuedanMode = "saved" | "confirmed" | "implicit" | "typed" | "unknown";
export function quedanMode(line: RefillLine, draft?: RefillDraft): QuedanMode {
  if (draft && draft.before !== null) return "typed";
  if (draft?.confirmed) return "confirmed";
  const q = draft?.quantity.trim() ?? "";
  const quantity = q ? parseQuantity(q) : null;
  if (quantity !== null && quantity !== "0") return "implicit";
  return line.destination.quantity === null ? "unknown" : "saved";
}

/**
 * Next draft for an edit, keeping the saved-balance snapshot only while the
 * row already relies on it (so a later refresh is caught, not substituted).
 */
export function patchRefillDraft(
  line: RefillLine,
  prev: RefillDraft | undefined,
  patch: Partial<RefillDraft>,
): RefillDraft {
  const current: RefillDraft = prev ?? { before: null, quantity: "" };
  const mode = quedanMode(line, current);
  const reliesOnSaved = mode === "confirmed" || mode === "implicit";
  const base =
    "base" in patch
      ? patch.base
      : reliesOnSaved && current.base !== undefined
        ? current.base
        : line.destination.quantity;
  return { ...current, ...patch, base };
}

/**
 * Rows for every completed line, in display order; blank lines are skipped.
 * `issues` lists destination ids that block review; `overLimit` flags more
 * than MAX_REFILL_ROWS rows.
 */
export function buildRefillRows(
  drafts: RefillDraftMap,
  lines: RefillLine[],
): { rows: RefillRow[]; issues: string[]; overLimit: boolean } {
  const rows: RefillRow[] = [],
    issues: string[] = [];
  const sources = new Map<string, string>();
  for (const line of lines) {
    const check = checkRefill(line, drafts[line.destination.id]);
    if (check.state === "empty") continue;
    if (check.state === "count") {
      rows.push({
        count_only: true,
        destination_item_id: line.destination.id,
        expected_destination_revision: line.destination.revision,
        before_quantity: check.before,
      });
      continue;
    }
    if (check.state !== "ok" || !line.source) {
      issues.push(line.destination.id);
      continue;
    }
    // Backend rejects a payload that touches the same item twice.
    if (sources.has(line.source.id)) {
      issues.push(line.destination.id);
      continue;
    }
    sources.set(line.source.id, line.destination.id);
    rows.push({
      source_item_id: line.source.id,
      destination_item_id: line.destination.id,
      expected_source_revision: line.source.revision,
      expected_destination_revision: line.destination.revision,
      before_quantity: check.before,
      quantity: check.quantity,
    });
  }
  return { rows, issues, overLimit: rows.length > MAX_REFILL_ROWS };
}
