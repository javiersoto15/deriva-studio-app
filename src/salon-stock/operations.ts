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
    counts: list("counts").map((c) => normalizeCount(c, preview)),
    items: list("items").map(normalizeItem),
    movements: list("movements").map(normalizeMovement),
    link:
      x.link === undefined || x.link === null ? null : normalizeLink(x.link),
  };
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

/**
 * Display-only candidates: unlinked fridge/cleaning items whose normalized
 * name shares a meaningful token with the source. Never used to transfer.
 */
export function linkCandidates(
  source: SalonItem,
  items: SalonItem[],
  links: ProductLink[],
): { item: SalonItem; unitsMatch: boolean }[] {
  const linked = new Set(
    links
      .filter((l) => l.source_item_id === source.id)
      .map((l) => l.destination_item_id),
  );
  const tokens = (s: string) =>
    new Set(
      normalizeName(s)
        .split(/\s+/)
        .filter((t) => t.length >= 4),
    );
  const mine = tokens(source.name);
  return items
    .filter(
      (i) =>
        (i.location === "fridge" || i.location === "cleaning") &&
        !linked.has(i.id),
    )
    .map((item) => {
      const theirs = tokens(item.name);
      let shared = 0;
      for (const t of mine) if (theirs.has(t)) shared++;
      return { item, shared };
    })
    .filter((x) => x.shared > 0)
    .sort(
      (a, b) =>
        b.shared - a.shared || a.item.name.localeCompare(b.item.name, "es"),
    )
    .slice(0, 3)
    .map(({ item }) => ({ item, unitsMatch: sameUnit(source, item) }));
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
