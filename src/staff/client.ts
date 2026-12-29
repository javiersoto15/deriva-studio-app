import { normalizeAttendance, type Attendance, type PunchPayload } from "./attendance";
import { normalizeExceptions, normalizeReview, type ReviewApi } from "./review";
import { normalizeTeam, type TeamApi } from "./team";

const TIMEOUT_MS = 12_000;

export class AttendanceError extends Error {
  constructor(
    public status: number | null,
    /** The server may have recorded the punch; only the same request can settle it. */
    public ambiguous: boolean
  ) {
    super(`Attendance request failed (${status ?? "network"})`);
    this.name = "AttendanceError";
  }
}

export type AttendanceApi = {
  read: () => Promise<Attendance>;
  punch: (payload: PunchPayload) => Promise<Attendance>;
};

type TokenUser = { uid: string; getIdToken: () => Promise<string> };

/** Bound to one account: if another one is signed in, the request is never sent. */
export function createAttendanceApi(uid: string, currentUser: () => TokenUser | null): AttendanceApi & ReviewApi & TeamApi {
  async function bearer(): Promise<string> {
    const user = currentUser();
    if (user?.uid !== uid) throw new AttendanceError(401, false);
    let token: string;
    try {
      token = await user.getIdToken();
    } catch (error) {
      const offline = (error as { code?: unknown } | null)?.code === "auth/network-request-failed";
      throw offline ? new AttendanceError(null, true) : new AttendanceError(401, false);
    }
    if (currentUser()?.uid !== uid) throw new AttendanceError(401, false);
    return token;
  }

  async function request<T>(path: string, init: RequestInit, parse: (body: unknown) => T): Promise<T> {
    const token = await bearer();
    let response: Response;
    let body: unknown;
    try {
      response = await fetch(`/api/staff/attendance${path}`, {
        ...init,
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "application/json", Authorization: `Bearer ${token}`, ...init.headers }
      });
      if (response.ok) body = await response.json();
    } catch {
      throw new AttendanceError(null, true);
    }
    if (!response.ok) {
      const { status } = response;
      throw new AttendanceError(status, status >= 500 || status === 408 || status === 429);
    }
    try {
      return parse(body);
    } catch {
      throw new AttendanceError(502, true);
    }
  }

  const post = (payload: unknown): RequestInit => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  return {
    read: () => request("", { method: "GET" }, normalizeAttendance),
    punch: (payload) => request("", post(payload), normalizeAttendance),
    exceptions: () => request("/exceptions", { method: "GET" }, normalizeExceptions),
    team: (month) =>
      request(`/team?month=${encodeURIComponent(month)}`, { method: "GET" }, (body) => normalizeTeam(body, month)),
    review: (id, decision, reason) =>
      request(`/exceptions/${encodeURIComponent(id)}`, post({ decision, reason }), (body) =>
        normalizeReview(body, decision)
      )
  };
}
