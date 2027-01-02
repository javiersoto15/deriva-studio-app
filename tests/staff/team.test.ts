import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ownerView } from "../../app/(staff)/staff/_components/OwnerHome";
import { StaffDashboard } from "../../app/(staff)/staff/_components/StaffDashboard";
import { addMonths, formatMonth, monthOf, type Shift } from "../../src/staff/attendance";
import { AttendanceError, createAttendanceApi } from "../../src/staff/client";
import { INITIAL_REVIEW, ReviewSession, type ReviewState } from "../../src/staff/review";
import { AttendanceSession, INITIAL_STATE } from "../../src/staff/session";
import { canSeeTeam, INITIAL_TEAM, normalizeTeam, TeamSession, type Team, type TeamState } from "../../src/staff/team";

const NOW = "2026-12-29T16:00:00Z";
const shift = (patch: Partial<Shift> = {}): Shift => ({
  clock_in: "2026-12-28T11:02:00Z", lunch_start: "2026-12-28T16:05:00Z", lunch_end: "2026-12-28T16:37:00Z",
  clock_out: "2026-12-28T19:10:00Z", location_status: "captured", location_check: "inside",
  review_status: "not_required", worked_seconds: 27360, lunch_seconds: 1920, ...patch
});
const team = (month = "2026-12", staff: Team["staff"] = [{ id: "ana", name: "Ana", shifts: [shift()] }]): Team => ({ month, now: NOW, staff });
const noop = () => {};

function render(role: string, state: Partial<TeamState> | null, review: Partial<ReviewState> = {}) {
  return renderToStaticMarkup(
    createElement(StaffDashboard, {
      state: { ...INITIAL_STATE, load: "ready", attendance: { name: "Eva", role, now: NOW, revision: 0, shifts: [] } },
      review: { state: { ...INITIAL_REVIEW, load: "ready", ...review }, onDecide: noop, onRefresh: noop },
      team: state
        ? { state: { ...INITIAL_TEAM, month: "2026-12", load: "ready", ...state }, currentMonth: "2026-12", elapsedMs: 0, onMonth: noop, onRefresh: noop }
        : undefined,
      email: "", elapsedMs: 0, onPunch: noop, onRetry: noop, onRefresh: noop, onLeave: noop
    })
  );
}

test("the month follows Santiago, not UTC, and steps across years", () => {
  assert.equal(monthOf("2027-01-01T02:30:00Z"), "2026-12");
  assert.equal(monthOf("2027-01-01T03:30:00Z"), "2027-01");
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2027-01", -1), "2026-12");
  assert.equal(formatMonth("2026-12"), "Diciembre 2026");
});

test("only owners see the team", () => {
  assert.deepEqual(["owner", "manager", "staff", "kitchen_stock", undefined].map(canSeeTeam), [true, false, false, false, false]);
  assert.doesNotMatch(render("manager", null), /Equipo<|Mes anterior/);
});

test("an owner always has every destination, even with an empty queue and an empty team", () => {
  const html = render("owner", { team: team("2026-12", []) });
  const nav = html.slice(html.indexOf("<nav"), html.lastIndexOf("</nav>"));
  for (const href of ["#equipo", "#por-revisar", "#mi-jornada", "/stock", "/stock-cocina", "/stock-salon"])
    assert.ok(nav.includes(`href="${href}"`), href);
  assert.match(nav, /href="#equipo" aria-current="page"/);
  // Phones shorten what is seen, never what is announced.
  assert.match(nav.replace(/<[^>]+>/g, ""), /Stock de barraStock de cocinaStock Salón/);
  assert.match(nav, /Por revisar · 0/);
  assert.match(html, /No hay ubicaciones por revisar/);
  assert.match(html, /Marcar entrada/);
  assert.equal(ownerView("#por-revisar"), "por-revisar");
  assert.equal(ownerView("#revision-ubicaciones"), "por-revisar");
  assert.equal(ownerView("#otra"), "equipo");
});

test("the roster lists everyone with totals, presence and pending reviews", () => {
  const open = shift({ clock_in: "2026-12-29T11:00:00Z", lunch_start: undefined, lunch_end: undefined, clock_out: undefined, worked_seconds: 18000, lunch_seconds: 0, location_check: "outside", review_status: "pending" });
  const forgotten = shift({ clock_in: "2026-12-27T11:00:00Z", lunch_start: undefined, lunch_end: undefined, clock_out: undefined });
  const html = render("owner", {
    team: team("2026-12", [
      { id: "ana", name: "Ana", shifts: [open, shift()] },
      { id: "beto", name: "Beto", shifts: [] },
      { id: "caro", name: "Caro", shifts: [forgotten] }
    ])
  });
  assert.match(html, /Diciembre 2026/);
  assert.match(html, /<option value=""[^>]*>Todo el equipo/);
  assert.match(html, /En turno desde 08:00 · 1 en revisión/);
  assert.match(html, /12 h 36 min/);
  assert.match(html, /Beto.*Sin turnos registrados/);
  assert.match(html, /Sin salida desde dom 27 dic 08:00/);
  assert.match(html, /1 entrada con ubicación en revisión.*href="#por-revisar"/);
});

test("a response for another month or with a broken shift is rejected", () => {
  assert.throws(() => normalizeTeam(team("2026-11"), "2026-12"));
  assert.throws(() => normalizeTeam({ ...team(), staff: [{ id: "a", name: "A", shifts: [{}] }] }, "2026-12"));
  const older = shift({ clock_in: "2026-12-01T11:00:00Z" });
  const [ana] = normalizeTeam(team("2026-12", [{ id: "a", name: "A", shifts: [older, shift()] }]), "2026-12").staff;
  assert.equal(ana.shifts[1].clock_in, older.clock_in);
});

test("changing month hides the previous one at once, and a slow answer cannot replace it", async () => {
  const waiting = new Map<string, (value: Team) => void>();
  const session = new TeamSession({
    api: { team: (month) => new Promise((done) => waiting.set(month, done)) },
    onSessionExpired: noop
  });
  const december = session.load("2026-12");
  const november = session.load("2026-11");
  assert.equal(session.getState().team, null);
  waiting.get("2026-11")?.(team("2026-11"));
  await november;
  waiting.get("2026-12")?.(team("2026-12"));
  await december;
  assert.equal(session.getState().team?.month, "2026-11");
});

test("a failed refresh keeps the roster and says so; lost access removes it", async () => {
  const answers: Array<Team | Error> = [team(), new AttendanceError(null, true), new AttendanceError(403, false), new AttendanceError(401, false)];
  let expired = 0;
  const session = new TeamSession({
    api: { team: async () => { const next = answers.shift()!; if (next instanceof Error) throw next; return next; } },
    onSessionExpired: () => void (expired += 1)
  });
  await session.load("2026-12");
  await session.load();
  assert.equal(session.getState().stale, true);
  assert.equal(session.getState().team?.staff.length, 1);
  await session.load();
  assert.equal(session.getState().load, "forbidden");
  assert.equal(session.getState().team, null);
  await session.load();
  assert.equal(expired, 1);
});

test("signing out drops everyone's data and ignores late answers", async () => {
  let finish!: (value: Team) => void;
  const answers = [Promise.resolve(team()), new Promise<Team>((done) => (finish = done))];
  const session = new TeamSession({ api: { team: () => answers.shift()! }, onSessionExpired: noop });
  await session.load("2026-12");
  const late = session.load();
  session.dispose();
  assert.equal(session.getState().team, null);
  finish(team());
  await late;
  assert.equal(session.getState().team, null);

  const exceptions = async () => [{ id: "e", name: "Beto", clock_in: NOW, location_check: "outside" as const, location_status: "captured" as const }];
  const review = new ReviewSession({ api: { exceptions, review: async () => "approved" }, onSessionExpired: noop });
  await review.refresh();
  assert.equal(review.getState().items.length, 1);
  review.dispose();
  assert.equal(review.getState().items.length, 0);

  const own = { name: "Eva", role: "owner", now: NOW, revision: 0, shifts: [] };
  const attendance = new AttendanceSession({ api: { read: async () => own, punch: async () => own }, locate: async () => ({ location_status: "denied" }), onSessionExpired: noop });
  await attendance.refresh();
  attendance.dispose();
  assert.equal(attendance.getState().attendance, null);
});

test("the client asks for one month as the bound account only", async () => {
  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = async (url) => (urls.push(String(url)), Response.json(team()));
  const user = (uid: string) => ({ uid, getIdToken: async () => "t" });
  try {
    await assert.rejects(createAttendanceApi("eva", () => user("beto")).team("2026-12"), (error: AttendanceError) => error.status === 401);
    assert.equal((await createAttendanceApi("eva", () => user("eva")).team("2026-12")).staff[0].name, "Ana");
    assert.deepEqual(urls, ["/api/staff/attendance/team?month=2026-12"]);
  } finally {
    globalThis.fetch = original;
  }
});
