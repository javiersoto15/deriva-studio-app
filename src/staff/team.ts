import { instant, isMonth, normalizeShift, type Shift } from "./attendance";
import { AttendanceError } from "./client";

export type TeamMember = {
  id: string;
  name: string;
  /** Newest first; empty when the person has no shifts in the month. */
  shifts: Shift[];
};

export type Team = { month: string; now: string; staff: TeamMember[] };

export type TeamApi = { team: (month: string) => Promise<Team> };

export const canSeeTeam = (role: string | undefined) => role === "owner";

export function normalizeTeam(value: unknown, month: string): Team {
  const raw = (value ?? {}) as Record<string, unknown>;
  // Another month's hours under this month's title would be worse than an error.
  if (raw.month !== month || !isMonth(month) || !Array.isArray(raw.staff)) throw new Error("Invalid team response");
  return {
    month,
    now: instant(raw.now, "now"),
    staff: raw.staff.map((entry: unknown) => {
      const member = (entry ?? {}) as Record<string, unknown>;
      if (typeof member.id !== "string" || !member.id || typeof member.name !== "string" || !Array.isArray(member.shifts))
        throw new Error("Invalid team member");
      return {
        id: member.id,
        name: member.name,
        shifts: member.shifts
          .map(normalizeShift)
          .sort((a, b) => Date.parse(b.clock_in) - Date.parse(a.clock_in))
      };
    })
  };
}

export type TeamState = {
  /** Empty until the first load. */
  month: string;
  load: "loading" | "ready" | "error" | "forbidden";
  team: Team | null;
  receivedAt: number;
  /** The last refresh failed; `team` is an earlier read of the same month. */
  stale: boolean;
};

export const INITIAL_TEAM: TeamState = { month: "", load: "loading", team: null, receivedAt: 0, stale: false };

/** The whole team's month, for one owner. Disposing it drops everyone's data. */
export class TeamSession {
  private state = INITIAL_TEAM;
  private listeners = new Set<() => void>();
  private disposed = false;
  /** Only the latest request may change the screen. */
  private latest = 0;

  constructor(private deps: { api: TeamApi; onSessionExpired: () => void; clock?: () => number }) {}

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  dispose() {
    this.disposed = true;
    this.listeners.clear();
    this.state = INITIAL_TEAM;
  }

  /** Without a month, reads the one on screen again. */
  load = async (month = this.state.month): Promise<void> => {
    if (this.disposed || !isMonth(month)) return;
    const request = ++this.latest;
    if (month !== this.state.month) this.set({ ...INITIAL_TEAM, month });
    else if (!this.state.team) this.set({ load: "loading" });
    try {
      const team = await this.deps.api.team(month);
      if (this.disposed || request !== this.latest) return;
      this.set({ load: "ready", team, receivedAt: (this.deps.clock ?? Date.now)(), stale: false });
    } catch (error) {
      if (this.disposed || request !== this.latest) return;
      const status = error instanceof AttendanceError ? error.status : null;
      if (status === 401) this.deps.onSessionExpired();
      else if (status === 403) this.set({ ...INITIAL_TEAM, month, load: "forbidden" });
      else this.set(this.state.team ? { stale: true } : { load: "error" });
    }
  };

  private set(patch: Partial<TeamState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
}
