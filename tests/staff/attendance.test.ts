import assert from "node:assert/strict";
import test from "node:test";
import {
  allowedActions,
  formatDuration,
  formatPunch,
  formatTime,
  liveTotals,
  normalizeAttendance,
  shiftPhase,
  stockLinks,
  type Shift
} from "../../src/staff/attendance";

const shift = (extra: Partial<Shift> = {}): Shift => ({
  clock_in: "2026-12-28T11:02:00Z",
  location_status: "captured",
  location_check: "inside",
  review_status: "not_required",
  worked_seconds: 3600,
  lunch_seconds: 0,
  ...extra
});
const body = (shifts: unknown[] = []) => ({ name: "Ana", role: "staff", now: "2026-12-28T12:02:00Z", revision: 1, shifts });

test("each shift state offers exactly the punches the server accepts", () => {
  const lunch = { lunch_start: "2026-12-28T16:00:00Z" };
  const back = { ...lunch, lunch_end: "2026-12-28T16:30:00Z" };
  const actions = (value: Shift[]) => allowedActions(normalizeAttendance(body(value)));
  assert.deepEqual(actions([]), ["clock_in"]);
  assert.deepEqual(actions([shift()]), ["lunch_start", "clock_out"]);
  assert.deepEqual(actions([shift(lunch)]), ["lunch_end"]);
  assert.deepEqual(actions([shift(back)]), ["clock_out"]);
  assert.deepEqual(actions([shift({ ...back, clock_out: "2026-12-28T20:00:00Z" })]), ["clock_in"]);
});

test("live totals advance only the clock that is running", () => {
  assert.deepEqual(liveTotals(shift(), 60_000), { worked: 3660, lunch: 0 });
  assert.deepEqual(liveTotals(shift({ lunch_start: "2026-12-28T12:00:00Z", lunch_seconds: 120 }), 60_000), {
    worked: 3600,
    lunch: 180
  });
  assert.deepEqual(liveTotals(shift({ clock_out: "2026-12-28T12:02:00Z" }), 60_000), { worked: 3600, lunch: 0 });
  assert.deepEqual(liveTotals(shift(), -5_000), { worked: 3600, lunch: 0 });
});

test("a malformed response is rejected instead of shown", () => {
  assert.throws(() => normalizeAttendance(null));
  assert.throws(() => normalizeAttendance({ ...body(), revision: "1" }));
  assert.throws(() => normalizeAttendance(body([{ ...shift(), clock_in: "ayer" }])));
  assert.throws(() => normalizeAttendance(body([{ ...shift(), location_status: "tracked" }])));
});

test("an older backend without review fields still loads, but unknown values do not", () => {
  const { location_check: _check, review_status: _review, ...legacy } = shift();
  const [loaded] = normalizeAttendance(body([legacy])).shifts;
  assert.equal(loaded.review_status, "not_required");
  assert.throws(() => normalizeAttendance(body([{ ...shift(), review_status: "denied" }])));
  assert.throws(() => normalizeAttendance(body([{ ...shift(), location_check: "near" }])));
});

test("times use Santiago, including summer time and midnight crossings", () => {
  assert.equal(formatTime("2026-12-28T11:02:00Z"), "08:02");
  assert.equal(formatTime("2026-07-28T12:02:00Z"), "08:02");
  assert.equal(formatTime("2026-12-28T03:05:00Z"), "00:05");
  assert.match(formatPunch("2026-12-29T03:30:00Z", "2026-12-29T02:00:00Z"), /29 dic 00:30$/);
  assert.equal(formatDuration(59), "0 min");
  assert.equal(formatDuration(3600 * 7 + 60 * 36 + 59), "7 h 36 min");
});

test("stock links match each role's backend access", () => {
  const all = ["/stock", "/stock-cocina", "/stock-salon"];
  const hrefs = (role: string) => stockLinks(role).map((link) => link.href);
  for (const role of ["owner", "manager", "staff"]) assert.deepEqual(hrefs(role), all);
  assert.deepEqual(hrefs("kitchen_stock"), ["/stock-cocina"]);
  assert.deepEqual(hrefs("salon_stock"), ["/stock-salon"]);
  assert.deepEqual(hrefs("member"), []);
  assert.deepEqual(hrefs("constructor"), []);
});

test("a shift without a clock-out is the open one", () => {
  assert.equal(shiftPhase(null), "off");
  assert.equal(shiftPhase(shift()), "working");
});
