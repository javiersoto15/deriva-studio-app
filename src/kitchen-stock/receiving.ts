// Kitchen receiving model (Stock de cocina › Recepciones). Pure functions.
// A delivery is confirmed once; each line either adds its quantity, reuses an
// addition already recorded for it, or points at a count that already includes
// it. The backend revalidates everything inside one transaction.
import type {
  ReceiptCandidate,
  ReceiptCandidates,
  ReceiptCreate,
  ReceiptCreateLine,
  ReceiptStockAction,
} from "../kitchen-purchasing/types";
import { parseQuantity } from "./model";
import type { KitchenItem } from "./types";

export type ReceiptDraftLine = {
  itemId: string;
  quantity: string;
  /** Set after the line is checked against the item's stock history. */
  check?: LineCheck;
  choice?: LineChoice;
  evidence: string;
};

export type ReceiptDraft = {
  supplierName: string;
  supplierRut: string;
  reference: string;
  /** datetime-local value in the device's (Chile) time zone. */
  receivedAt: string;
  lines: ReceiptDraftLine[];
};

/** What the server already knows about this item around the delivery time. */
export type LineCheck = {
  /** Fingerprint of the inputs the check was made for; stale when they change. */
  key: string;
  revision: number;
  stockUnit: string | null;
  /** Unclaimed additions of the same quantity recorded at/after arrival: may be this delivery. */
  sameDelivery: ReceiptCandidate[];
  /** Same-quantity additions earlier that day: cannot be this delivery, must be declared distinct. */
  earlier: ReceiptCandidate[];
  /** Physical counts observed at/after arrival: they already include it, so adding is blocked. */
  countsAfter: ReceiptCandidate[];
  /** The item has never been counted, so a plain addition is refused. */
  uncounted: boolean;
  /**
   * Movement ids the server flagged as a possible duplicate (409
   * possible_existing_receipt) that the candidate list cannot show, e.g. an
   * addition already claimed by another delivery. Adding means declaring them distinct.
   */
  flagged: string[];
};

export type LineChoice =
  | { action: "add" }
  | { action: "link_existing"; movementId: string }
  | { action: "included_in_count"; movementId: string };

export const checkKey = (line: Pick<ReceiptDraftLine, "itemId" | "quantity">, receivedAt: string) =>
  `${line.itemId}|${parseQuantity(line.quantity) ?? ""}|${receivedAt}`;

/** Local datetime-local value → ISO instant. */
export function receivedAtISO(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function localNow(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/** Midnight (America/Santiago) of the delivery day, as an ISO instant. */
export function santiagoDayStart(iso: string): string {
  const at = new Date(iso);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Santiago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  // Wall-clock offset at this instant, then step back to 00:00 local.
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offset = wall - Math.floor(at.getTime() / 1000) * 1000;
  return new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day) - offset).toISOString();
}

/** Classify candidates fetched from the start of the delivery day. */
export function classifyCandidates(
  result: ReceiptCandidates,
  receivedAtIso: string,
  item: Pick<KitchenItem, "quantity">,
  key: string,
  flagged: string[] = [],
): LineCheck {
  const at = Date.parse(receivedAtIso);
  const adds = result.candidates.filter((c) => c.action === "link_existing" && c.movement_id);
  const time = (c: ReceiptCandidate) => Date.parse(c.recorded_at ?? c.observed_at ?? "");
  const observed = (c: ReceiptCandidate) => Date.parse(c.observed_at ?? c.recorded_at ?? "");
  return {
    key,
    revision: result.stock_revision,
    stockUnit: result.stock_unit,
    sameDelivery: adds.filter((c) => time(c) >= at),
    earlier: adds.filter((c) => time(c) < at),
    countsAfter: result.candidates
      .filter((c) => c.action === "included_in_count" && c.movement_id && observed(c) >= at)
      .sort((a, b) => observed(a) - observed(b)),
    uncounted: item.quantity === null,
    flagged: flagged.filter((id) => !adds.some((c) => c.movement_id === id)),
  };
}

/** Choices a cook can make for one checked line. Adding is never offered when a later count already includes it. */
export function lineOptions(check: LineCheck): LineChoice[] {
  const out: LineChoice[] = [];
  for (const c of check.sameDelivery) out.push({ action: "link_existing", movementId: c.movement_id! });
  if (check.countsAfter[0]) out.push({ action: "included_in_count", movementId: check.countsAfter[0].movement_id! });
  if (!check.countsAfter.length && !check.uncounted) out.push({ action: "add" });
  return out;
}

/** True when the cook must pick an option instead of the plain addition. */
export const needsDecision = (check: LineCheck) =>
  check.sameDelivery.length > 0 || check.countsAfter.length > 0 || check.earlier.length > 0 || check.flagged.length > 0;

export type LineProblem = "quantity" | "unchecked" | "choice" | "evidence" | "blocked";

export function lineProblem(line: ReceiptDraftLine, receivedAt: string): LineProblem | null {
  if (!parseQuantity(line.quantity) || parseQuantity(line.quantity) === "0") return "quantity";
  if (!line.check || line.check.key !== checkKey(line, receivedAt)) return "unchecked";
  const options = lineOptions(line.check);
  if (!options.length) return "blocked";
  const choice = line.choice ?? (needsDecision(line.check) ? undefined : { action: "add" as const });
  if (!choice || !options.some((o) => sameChoice(o, choice))) return "choice";
  if (choice.action !== "add" && !line.evidence.trim()) return "evidence";
  return null;
}

export const sameChoice = (a: LineChoice, b: LineChoice) =>
  a.action === b.action && (a.action === "add" || a.movementId === (b as { movementId: string }).movementId);

export function effectiveChoice(line: ReceiptDraftLine): LineChoice {
  if (line.choice) return line.choice;
  return { action: "add" };
}

export function draftProblems(draft: ReceiptDraft): string[] {
  const out: string[] = [];
  if (!draft.supplierName.trim()) out.push("Falta el proveedor");
  if (draft.supplierName.trim().length > 200) out.push("El proveedor es muy largo");
  if (draft.reference.trim().length > 200) out.push("La guía es muy larga");
  const iso = receivedAtISO(draft.receivedAt);
  if (!iso) out.push("Falta la hora de llegada");
  else if (Date.parse(iso) > Date.now() + 60_000) out.push("La hora de llegada no puede ser futura");
  if (!draft.lines.length) out.push("Agrega al menos un artículo");
  if (new Set(draft.lines.map((l) => l.itemId)).size !== draft.lines.length) out.push("Cada artículo va una sola vez");
  return out;
}

/** Exact request body. Distinct ids only accompany a plain addition. */
export function buildReceiptPayload(draft: ReceiptDraft, requestId: string): ReceiptCreate {
  const lines: ReceiptCreateLine[] = draft.lines.map((l) => {
    const choice = effectiveChoice(l);
    const quantity = parseQuantity(l.quantity)!;
    const base: ReceiptCreateLine = {
      stock_item_id: l.itemId,
      quantity,
      expected_revision: l.check!.revision,
      stock_action: choice.action as ReceiptStockAction,
    };
    if (choice.action === "add") {
      const distinct = [...[...l.check!.sameDelivery, ...l.check!.earlier].map((c) => c.movement_id!), ...l.check!.flagged].filter(Boolean);
      if (distinct.length) base.distinct_receipt_movement_ids = [...new Set(distinct)];
      if (l.evidence.trim()) base.evidence = l.evidence.trim();
    } else {
      base.movement_id = choice.movementId;
      base.evidence = l.evidence.trim();
    }
    return base;
  });
  const out: ReceiptCreate = {
    request_id: requestId,
    supplier_name: draft.supplierName.trim(),
    received_at: receivedAtISO(draft.receivedAt)!,
    lines,
  };
  if (draft.supplierRut.trim()) out.supplier_rut = draft.supplierRut.trim();
  if (draft.reference.trim()) out.reference = draft.reference.trim();
  return out;
}

// ---------- pending (uncertain delivery) ----------
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const pendingKey = (uid: string) => `deriva:kitchen-receipt:pending:${uid}`;

export function writePendingReceipt(storage: StorageLike | null, uid: string, payload: ReceiptCreate) {
  try {
    storage?.setItem(pendingKey(uid), JSON.stringify(payload));
  } catch {}
}
export function clearPendingReceipt(storage: StorageLike | null, uid: string) {
  try {
    storage?.removeItem(pendingKey(uid));
  } catch {}
}
export function readPendingReceipt(storage: StorageLike | null, uid: string): ReceiptCreate | null {
  try {
    const raw = storage?.getItem(pendingKey(uid));
    if (!raw) return null;
    const v = JSON.parse(raw) as ReceiptCreate;
    const valid =
      typeof v?.request_id === "string" &&
      v.request_id.length > 0 &&
      typeof v.supplier_name === "string" &&
      v.supplier_name.trim().length > 0 &&
      typeof v.received_at === "string" &&
      !Number.isNaN(Date.parse(v.received_at)) &&
      Array.isArray(v.lines) &&
      v.lines.length > 0 &&
      v.lines.every(
        (l) =>
          typeof l?.stock_item_id === "string" &&
          typeof l.quantity === "string" &&
          parseQuantity(l.quantity) === l.quantity &&
          Number.isSafeInteger(l.expected_revision) &&
          ["add", "link_existing", "included_in_count"].includes(l.stock_action),
      );
    return valid ? v : null;
  } catch {
    return null;
  }
}

/**
 * After a failed confirmation: keep the exact request only when the outcome is
 * unknown. A definite refusal (4xx) was not applied — it is never retried
 * silently; the cook reviews and the next confirmation uses a new id.
 */
export function receiptRecovery(failure: { status: number | null; ambiguous: boolean }) {
  const auth = failure.status === 401 || failure.status === 403;
  return {
    keepRequest: failure.ambiguous || auth,
    reauthenticate: auth,
    recheck: !failure.ambiguous && !auth && failure.status === 409,
  };
}
