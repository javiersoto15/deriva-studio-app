import {
  LOCATION_CHECKS,
  LOCATION_STATUSES,
  type LocationCheck,
  type LocationStatus
} from "./attendance";
import { AttendanceError } from "./client";

export const REASON_LIMIT = 500;
/** The server returns the oldest pending entries up to this many. */
export const QUEUE_LIMIT = 100;

export type ReviewDecision = "approved" | "rejected";

/** Someone else's clock-in whose location needs a decision. The punch itself always stands. */
export type LocationException = {
  id: string;
  name: string;
  clock_in: string;
  location_check: LocationCheck;
  location_status: LocationStatus;
  distance_m?: number;
  accuracy_m?: number;
};

export type ReviewApi = {
  exceptions: () => Promise<LocationException[]>;
  review: (id: string, decision: ReviewDecision, reason: string) => Promise<ReviewDecision>;
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

function meters(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error("Invalid distance");
  return value;
}

export function normalizeExceptions(value: unknown): LocationException[] {
  if (!isObject(value) || !Array.isArray(value.exceptions)) throw new Error("Invalid exceptions response");
  return value.exceptions.map((raw: unknown) => {
    if (
      !isObject(raw) ||
      typeof raw.id !== "string" ||
      !raw.id ||
      typeof raw.name !== "string" ||
      typeof raw.clock_in !== "string" ||
      Number.isNaN(Date.parse(raw.clock_in)) ||
      !LOCATION_CHECKS.includes(raw.location_check as LocationCheck) ||
      !LOCATION_STATUSES.includes(raw.location_status as LocationStatus)
    )
      throw new Error("Invalid exception");
    return {
      id: raw.id,
      name: raw.name,
      clock_in: raw.clock_in,
      location_check: raw.location_check as LocationCheck,
      location_status: raw.location_status as LocationStatus,
      distance_m: meters(raw.distance_m),
      accuracy_m: meters(raw.accuracy_m)
    };
  });
}

export function normalizeReview(value: unknown, decision: ReviewDecision): ReviewDecision {
  if (!isObject(value) || value.review_status !== decision) throw new Error("Invalid review response");
  return decision;
}

export const canReview = (role: string | undefined) => role === "manager" || role === "owner";

export function formatMeters(value: number): string {
  return value < 1000
    ? `${Math.round(value)} m`
    : `${(value / 1000).toLocaleString("es-CL", { maximumFractionDigits: 1 })} km`;
}

export type ReviewState = {
  load: "loading" | "ready" | "error" | "forbidden";
  items: LocationException[];
  /** The last refresh failed; `items` is an earlier read. */
  stale: boolean;
  deciding: { id: string; decision: ReviewDecision } | null;
  notice: { tone: "done" | "problem"; text: string } | null;
  /** Why the last decision on a still-pending entry did not go through. */
  failure: { id: string; text: string } | null;
};

export const INITIAL_REVIEW: ReviewState = {
  load: "loading",
  items: [],
  stale: false,
  deciding: null,
  notice: null,
  failure: null
};

/** One reviewer's queue. Like AttendanceSession, it is bound to an account and disposed with it. */
export class ReviewSession {
  private state = INITIAL_REVIEW;
  private listeners = new Set<() => void>();
  private disposed = false;
  /** Bumped when a decision settles, so a read that began earlier cannot undo it on screen. */
  private generation = 0;

  constructor(private deps: { api: ReviewApi; onSessionExpired: () => void }) {}

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  dispose() {
    this.disposed = true;
    this.listeners.clear();
    this.state = INITIAL_REVIEW;
  }

  /** Resolves true when the queue on screen is the server's current one. */
  refresh = async (): Promise<boolean> => {
    if (this.disposed) return false;
    const { generation } = this;
    if (this.state.load === "error") this.set({ load: "loading" });
    try {
      const items = await this.deps.api.exceptions();
      if (this.disposed || generation !== this.generation) return false;
      this.set({ load: "ready", items, stale: false });
      return true;
    } catch (error) {
      if (this.disposed || generation !== this.generation) return false;
      if (error instanceof AttendanceError && error.status === 401) this.deps.onSessionExpired();
      else if (error instanceof AttendanceError && error.status === 403)
        this.set({ ...INITIAL_REVIEW, load: "forbidden" });
      else this.set(this.state.load === "ready" ? { stale: true } : { load: "error" });
      return false;
    }
  };

  decide = async (id: string, decision: ReviewDecision, rawReason: string): Promise<void> => {
    const item = this.state.items.find((entry) => entry.id === id);
    const reason = rawReason.trim();
    if (this.disposed || this.state.deciding || !item || !reason || reason.length > REASON_LIMIT) return;
    this.set({ deciding: { id, decision }, notice: null, failure: null });
    try {
      await this.deps.api.review(id, decision, reason);
      if (this.disposed) return;
      this.settle(id, {
        tone: "done",
        text: `Ubicación de ${item.name} ${decision === "approved" ? "aprobada" : "rechazada"}. Su entrada sigue registrada.`
      });
      await this.refresh();
    } catch (error) {
      if (this.disposed) return;
      await this.recover(item, error);
    }
  };

  private async recover(item: LocationException, error: unknown) {
    const status = error instanceof AttendanceError ? error.status : null;
    const ambiguous = !(error instanceof AttendanceError) || error.ambiguous;
    if (status === 401) {
      this.set({ deciding: null });
      this.deps.onSessionExpired();
      return;
    }
    if (status === 409) {
      this.settle(item.id, {
        tone: "problem",
        text: `La ubicación de ${item.name} ya estaba revisada. No cambiamos esa decisión.`
      });
      await this.refresh();
      return;
    }
    if (!ambiguous) {
      this.fail(
        item.id,
        status === 403 ? "Tu cuenta no puede revisar esta entrada." : "No se guardó. Revisa el motivo e inténtalo de nuevo."
      );
      if (status === 403) await this.refresh();
      return;
    }
    // The answer was lost: read the queue back before saying anything.
    this.generation += 1;
    const current = await this.refresh();
    if (this.disposed || this.state.load === "forbidden") return;
    if (current && !this.state.items.some((entry) => entry.id === item.id)) {
      this.settle(item.id, {
        tone: "problem",
        text: `La ubicación de ${item.name} ya está revisada, pero no pudimos confirmar si fue con tu decisión.`
      });
      return;
    }
    this.fail(
      item.id,
      current
        ? "Tu decisión no aparece guardada. Puedes reintentar: no se duplica."
        : "No sabemos si tu decisión quedó guardada. Reintenta con conexión: no se duplica."
    );
  }

  private settle(id: string, notice: NonNullable<ReviewState["notice"]>) {
    this.generation += 1;
    this.set({ deciding: null, notice, failure: null, items: this.state.items.filter((entry) => entry.id !== id) });
  }

  private fail(id: string, text: string) {
    this.set({ deciding: null, failure: { id, text } });
  }

  private set(patch: Partial<ReviewState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
}
