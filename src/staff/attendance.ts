export const LOCATION_STATUSES = ["captured", "denied", "unavailable"] as const;
export type LocationStatus = (typeof LOCATION_STATUSES)[number];
/** Where the server placed the clock-in relative to the café. */
export const LOCATION_CHECKS = ["inside", "outside", "uncertain", "unavailable"] as const;
export type LocationCheck = (typeof LOCATION_CHECKS)[number];
/** The outcome for the location only; no status removes or changes a punch. */
export const REVIEW_STATUSES = ["not_required", "pending", "approved", "rejected"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export type PunchAction = "clock_in" | "lunch_start" | "lunch_end" | "clock_out";
export type StaffRole = "owner" | "manager" | "staff" | "kitchen_stock" | "salon_stock";

export type Shift = {
  clock_in: string;
  lunch_start?: string;
  lunch_end?: string;
  clock_out?: string;
  location_status: LocationStatus;
  location_check: LocationCheck;
  review_status: ReviewStatus;
  /** Net of lunch, as of the snapshot's `now`. */
  worked_seconds: number;
  lunch_seconds: number;
};

export type Attendance = {
  name: string;
  role: string;
  now: string;
  revision: number;
  /** Newest first, up to 30. */
  shifts: Shift[];
};

export type LocationReading =
  | { location_status: "denied" | "unavailable" }
  | {
      location_status: "captured";
      location: { latitude: number; longitude: number; accuracy_m: number };
    };

export type PunchPayload = {
  action: PunchAction;
  request_id: string;
  expected_revision: number;
} & Partial<{ location_status: LocationStatus; location: { latitude: number; longitude: number; accuracy_m: number } }>;

function fail(field: string): never {
  throw new Error(`Invalid attendance response: ${field}`);
}

export function instant(value: unknown, field: string): string {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) fail(field);
  return value;
}

function count(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) fail(field);
  return value;
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown, field: string): T {
  if (!allowed.includes(value as T)) fail(field);
  return value as T;
}

export function normalizeShift(value: unknown): Shift {
  if (!value || typeof value !== "object") fail("shift");
  const raw = value as Record<string, unknown>;
  const shift: Shift = {
    clock_in: instant(raw.clock_in, "clock_in"),
    location_status: oneOf(LOCATION_STATUSES, raw.location_status, "location_status"),
    // Absent on a backend without location reviews; the dashboard must keep working there.
    location_check: oneOf(LOCATION_CHECKS, raw.location_check ?? "unavailable", "location_check"),
    review_status: oneOf(REVIEW_STATUSES, raw.review_status ?? "not_required", "review_status"),
    worked_seconds: count(raw.worked_seconds, "worked_seconds"),
    lunch_seconds: count(raw.lunch_seconds, "lunch_seconds")
  };
  for (const key of ["lunch_start", "lunch_end", "clock_out"] as const) {
    if (raw[key] !== undefined && raw[key] !== null) shift[key] = instant(raw[key], key);
  }
  return shift;
}

export function normalizeAttendance(value: unknown): Attendance {
  if (!value || typeof value !== "object") fail("body");
  const raw = value as Record<string, unknown>;
  if (typeof raw.name !== "string") fail("name");
  if (typeof raw.role !== "string") fail("role");
  if (!Array.isArray(raw.shifts)) fail("shifts");
  return {
    name: raw.name,
    role: raw.role,
    now: instant(raw.now, "now"),
    revision: count(raw.revision, "revision"),
    shifts: raw.shifts.map(normalizeShift)
  };
}

export type ShiftPhase = "off" | "working" | "lunch" | "after_lunch";

export function openShift(attendance: Attendance): Shift | null {
  const latest = attendance.shifts[0];
  return latest && !latest.clock_out ? latest : null;
}

export function shiftPhase(shift: Shift | null): ShiftPhase {
  if (!shift || shift.clock_out) return "off";
  if (!shift.lunch_start) return "working";
  return shift.lunch_end ? "after_lunch" : "lunch";
}

const ALLOWED: Record<ShiftPhase, readonly PunchAction[]> = {
  off: ["clock_in"],
  working: ["lunch_start", "clock_out"],
  lunch: ["lunch_end"],
  after_lunch: ["clock_out"]
};

export function allowedActions(attendance: Attendance): readonly PunchAction[] {
  return ALLOWED[shiftPhase(openShift(attendance))];
}

/** Server totals carried forward by the time elapsed since the snapshot arrived. */
export function liveTotals(shift: Shift, elapsedMs: number): { worked: number; lunch: number } {
  const elapsed = Math.max(0, Math.floor(elapsedMs / 1000));
  const phase = shiftPhase(shift);
  return {
    worked: shift.worked_seconds + (phase === "working" || phase === "after_lunch" ? elapsed : 0),
    lunch: shift.lunch_seconds + (phase === "lunch" ? elapsed : 0)
  };
}

export type StockLink = { href: string; label: string };

const BAR: StockLink = { href: "/stock", label: "Stock de barra" };
const KITCHEN: StockLink = { href: "/stock-cocina", label: "Stock de cocina" };
const SALON: StockLink = { href: "/stock-salon", label: "Stock Salón" };

/** Mirrors the read roles on the backend's /admin/*-stock routes. */
const STOCK_LINKS: Record<StaffRole, readonly StockLink[]> = {
  owner: [BAR, KITCHEN, SALON],
  manager: [BAR, KITCHEN, SALON],
  staff: [BAR, KITCHEN, SALON],
  kitchen_stock: [KITCHEN],
  salon_stock: [SALON]
};

const ROLE_LABELS: Record<StaffRole, string> = {
  owner: "Dirección",
  manager: "Administración",
  staff: "Staff",
  kitchen_stock: "Cocina",
  salon_stock: "Salón"
};

function isStaffRole(role: string): role is StaffRole {
  return Object.hasOwn(STOCK_LINKS, role);
}

export function stockLinks(role: string): readonly StockLink[] {
  return isStaffRole(role) ? STOCK_LINKS[role] : [];
}

export function roleLabel(role: string): string {
  return isStaffRole(role) ? ROLE_LABELS[role] : "";
}

// The café's clock, never the device's.
const TIME_ZONE = "America/Santiago";
const clock = new Intl.DateTimeFormat("es-CL", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const day = new Intl.DateTimeFormat("es-CL", { timeZone: TIME_ZONE, weekday: "short", day: "numeric", month: "short" });
const longDay = new Intl.DateTimeFormat("es-CL", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

const monthName = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", month: "long" });

/** A shift still open after this long probably has a forgotten clock-out. */
export const LONG_SHIFT_SECONDS = 16 * 3600;

/** Calendar months travel as "2026-12". */
export const isMonth = (value: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
export const monthOf = (value: string | number) => dayKey.format(new Date(value)).slice(0, 7);
export function addMonths(month: string, change: number): string {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 + change, 1)).toISOString().slice(0, 7);
}
export function formatMonth(month: string): string {
  const name = monthName.format(new Date(`${month}-01T00:00:00Z`));
  return `${name.charAt(0).toLocaleUpperCase("es-CL")}${name.slice(1)} ${month.slice(0, 4)}`;
}

const clean = (text: string) => text.replace(/[.,]/g, "");

export const formatTime = (value: string | number) => clock.format(new Date(value));
export const formatDay = (value: string | number) => clean(day.format(new Date(value)));
export function formatLongDay(value: string | number): string {
  const text = clean(longDay.format(new Date(value)));
  return text.charAt(0).toLocaleUpperCase("es-CL") + text.slice(1);
}
export const sameDay = (a: string | number, b: string | number) =>
  dayKey.format(new Date(a)) === dayKey.format(new Date(b));

/** "08:02" on the reference day, otherwise "dom 27 dic 22:00". */
export function formatPunch(value: string, reference: string | number): string {
  return sameDay(value, reference) ? formatTime(value) : `${formatDay(value)} ${formatTime(value)}`;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes % 60} min`;
}
