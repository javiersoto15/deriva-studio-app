import {
  allowedActions,
  formatTime,
  openShift,
  type Attendance,
  type LocationReading,
  type PunchAction,
  type PunchPayload
} from "./attendance";
import { AttendanceError, type AttendanceApi } from "./client";

export type AttendanceState = {
  load: "loading" | "ready" | "error" | "forbidden";
  attendance: Attendance | null;
  /** Local time the snapshot arrived, used only to measure elapsed time. */
  receivedAt: number;
  /** The last refresh failed; `attendance` is an earlier read. */
  stale: boolean;
  phase: "idle" | "locating" | "sending";
  /** A punch the server may or may not have recorded. */
  unconfirmed: PunchPayload | null;
  notice: { tone: "done" | "problem"; text: string } | null;
};

export const INITIAL_STATE: AttendanceState = {
  load: "loading",
  attendance: null,
  receivedAt: 0,
  stale: false,
  phase: "idle",
  unconfirmed: null,
  notice: null
};

function recordedText(action: PunchAction, attendance: Attendance): string {
  const shift = action === "clock_out" ? attendance.shifts[0] : openShift(attendance);
  const at = shift?.[action];
  const suffix = at ? ` a las ${formatTime(at)}` : "";
  switch (action) {
    case "clock_in":
      return `Entrada registrada${suffix}.`;
    case "lunch_start":
      return `Salida a colación registrada${suffix}.`;
    case "lunch_end":
      return `Vuelta de colación registrada${suffix}.`;
    case "clock_out":
      return `Salida registrada${suffix}.`;
  }
}

type Dependencies = {
  api: AttendanceApi;
  locate: () => Promise<LocationReading>;
  onSessionExpired: () => void;
  requestId?: () => string;
  clock?: () => number;
};

/**
 * One signed-in account's attendance. Create one per account and dispose it on
 * sign-out: a disposed session ignores every response still in flight.
 */
export class AttendanceSession {
  private state = INITIAL_STATE;
  private listeners = new Set<() => void>();
  private disposed = false;

  constructor(private deps: Dependencies) {}

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  dispose() {
    this.disposed = true;
    this.listeners.clear();
    this.state = INITIAL_STATE;
  }

  refresh = async (): Promise<void> => {
    if (this.disposed || this.state.phase !== "idle") return;
    if (!this.state.attendance) this.set({ load: "loading" });
    try {
      const attendance = await this.deps.api.read();
      if (this.disposed) return;
      this.accept(attendance);
      const { unconfirmed } = this.state;
      // Once the revision moved on, that request can no longer create a punch.
      if (this.state.phase === "idle" && unconfirmed && attendance.revision > unconfirmed.expected_revision) {
        this.set({
          unconfirmed: null,
          notice: { tone: "done", text: "Actualizamos tu registro. Revisa que tu última marca esté bien." }
        });
      }
    } catch (error) {
      if (this.disposed || this.denied(error)) return;
      this.set(this.state.attendance ? { stale: true } : { load: "error" });
    }
  };

  punch = async (action: PunchAction): Promise<void> => {
    const { attendance, phase, unconfirmed } = this.state;
    if (this.disposed || phase !== "idle" || unconfirmed || !attendance) return;
    if (!allowedActions(attendance).includes(action)) return;
    let payload: PunchPayload = {
      action,
      request_id: (this.deps.requestId ?? (() => crypto.randomUUID()))(),
      expected_revision: attendance.revision
    };
    if (action === "clock_in") {
      this.set({ phase: "locating", notice: null });
      const reading = await this.deps.locate();
      if (this.disposed) return;
      payload = { ...payload, ...reading };
    }
    await this.send(payload);
  };

  /** Resends the identical request, which the server records at most once. */
  retry = async (): Promise<void> => {
    if (this.disposed || this.state.phase !== "idle" || !this.state.unconfirmed) return;
    await this.send(this.state.unconfirmed);
  };

  private async send(payload: PunchPayload) {
    this.set({ phase: "sending", notice: null });
    try {
      const attendance = await this.deps.api.punch(payload);
      if (this.disposed) return;
      this.accept(attendance);
      this.set({
        phase: "idle",
        unconfirmed: null,
        notice: { tone: "done", text: recordedText(payload.action, attendance) }
      });
    } catch (error) {
      if (this.disposed) return;
      this.set({ phase: "idle" });
      if (this.denied(error)) return;
      if (!(error instanceof AttendanceError) || error.ambiguous) {
        this.set({ unconfirmed: payload });
        return;
      }
      const conflict = error.status === 409;
      this.set({
        unconfirmed: null,
        notice: {
          tone: "problem",
          text: conflict
            ? "Tu registro cambió antes de esta marca y no la guardamos. Revisa el estado actual."
            : "No se guardó la marca. Actualiza e inténtalo de nuevo."
        }
      });
      if (conflict) await this.refresh();
    }
  }

  /** Never lets a slow read replace a newer punch. */
  private accept(attendance: Attendance) {
    const current = this.state.attendance;
    if (current && attendance.revision < current.revision) return;
    this.set({ load: "ready", attendance, receivedAt: (this.deps.clock ?? Date.now)(), stale: false });
  }

  private denied(error: unknown): boolean {
    if (!(error instanceof AttendanceError)) return false;
    if (error.status === 401) {
      this.deps.onSessionExpired();
      return true;
    }
    if (error.status === 403) {
      this.set({ load: "forbidden", attendance: null, unconfirmed: null, notice: null });
      return true;
    }
    return false;
  }

  private set(patch: Partial<AttendanceState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
}
