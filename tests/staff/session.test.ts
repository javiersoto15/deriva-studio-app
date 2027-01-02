import assert from "node:assert/strict";
import test from "node:test";
import type { Attendance, LocationReading, PunchPayload, Shift } from "../../src/staff/attendance";
import { AttendanceError, createAttendanceApi } from "../../src/staff/client";
import { AttendanceSession } from "../../src/staff/session";

const IN = "2026-12-28T11:02:00Z";
const open: Shift = { clock_in: IN, location_status: "denied", location_check: "unavailable", review_status: "pending", worked_seconds: 0, lunch_seconds: 0 };
const snap = (revision: number, shifts: Shift[] = []): Attendance => ({ name: "Ana", role: "staff", now: IN, revision, shifts });
const lost = () => new AttendanceError(null, true);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

function setup(options: {
  reads?: Array<Attendance | Error | Promise<Attendance>>;
  punches?: Array<Attendance | Error | Promise<Attendance>>;
  locate?: () => Promise<LocationReading>;
}) {
  const reads = [...(options.reads ?? [snap(0)])];
  const punches = [...(options.punches ?? [])];
  const sent: PunchPayload[] = [];
  const counts = { located: 0, expired: 0 };
  const take = async (queue: typeof reads) => {
    const next = queue.shift();
    assert.ok(next, "unexpected request");
    if (next instanceof Error) throw next;
    return next;
  };
  const session = new AttendanceSession({
    api: {
      read: () => take(reads),
      punch: (payload) => {
        sent.push(payload);
        return take(punches);
      }
    },
    locate: () => {
      counts.located += 1;
      return options.locate?.() ?? Promise.resolve({ location_status: "denied" });
    },
    onSessionExpired: () => void (counts.expired += 1)
  });
  return { session, sent, counts };
}

test("location is read only on clock-in, and a denial still punches", async () => {
  const { session, sent, counts } = setup({
    punches: [snap(1, [open]), snap(2, [{ ...open, lunch_start: "2026-12-28T16:00:00Z" }])]
  });
  await session.refresh();
  assert.equal(counts.located, 0);
  await session.punch("clock_in");
  assert.equal(sent[0].location_status, "denied");
  assert.equal("location" in sent[0], false);
  assert.match(session.getState().notice?.text ?? "", /Entrada registrada a las 08:02/);
  await session.punch("lunch_start");
  assert.equal(counts.located, 1);
  assert.deepEqual(Object.keys(sent[1]).sort(), ["action", "expected_revision", "request_id"]);
  assert.notEqual(sent[0].request_id, sent[1].request_id);
});

test("a lost response is retried with the identical request", async () => {
  const { session, sent } = setup({ punches: [lost(), lost(), snap(1, [open])] });
  await session.refresh();
  await session.punch("clock_in");
  assert.ok(session.getState().unconfirmed);
  await session.punch("clock_in");
  assert.equal(sent.length, 1, "no new punch while one is unconfirmed");
  await session.retry();
  await session.retry();
  assert.equal(sent.length, 3);
  assert.deepEqual(sent[1], sent[0]);
  assert.deepEqual(sent[2], sent[0]);
  assert.equal(session.getState().unconfirmed, null);
});

test("a refresh settles an unconfirmed punch only once the revision advanced", async () => {
  const { session } = setup({ reads: [snap(0), snap(0), snap(1, [open])], punches: [lost()] });
  await session.refresh();
  await session.punch("clock_in");
  await session.refresh();
  assert.ok(session.getState().unconfirmed);
  await session.refresh();
  assert.equal(session.getState().unconfirmed, null);
});

test("a 409 discards the punch and reloads the current state", async () => {
  const { session } = setup({ reads: [snap(0), snap(1, [open])], punches: [new AttendanceError(409, false)] });
  await session.refresh();
  await session.punch("clock_in");
  const state = session.getState();
  assert.equal(state.attendance?.revision, 1);
  assert.equal(state.unconfirmed, null);
  assert.equal(state.notice?.tone, "problem");
});

test("double taps and unavailable actions send nothing extra", async () => {
  const location = deferred<LocationReading>();
  const { session, sent } = setup({ punches: [snap(1, [open])], locate: () => location.promise });
  await session.refresh();
  await session.punch("clock_out");
  const first = session.punch("clock_in");
  await session.punch("clock_in");
  location.resolve({ location_status: "unavailable" });
  await first;
  assert.equal(sent.length, 1);
});

test("a slow read cannot replace a newer punch", async () => {
  const slow = deferred<Attendance>();
  const { session } = setup({ reads: [snap(0), slow.promise], punches: [snap(1, [open])] });
  await session.refresh();
  const reading = session.refresh();
  await session.punch("clock_in");
  slow.resolve(snap(0));
  await reading;
  assert.equal(session.getState().attendance?.revision, 1);
});

test("signing out during the location prompt never punches", async () => {
  const location = deferred<LocationReading>();
  const { session, sent } = setup({ locate: () => location.promise });
  await session.refresh();
  const punching = session.punch("clock_in");
  session.dispose();
  location.resolve({ location_status: "denied" });
  await punching;
  assert.equal(sent.length, 0);
});

test("a failed refresh keeps the last read, and access errors clear it", async () => {
  const { session, counts } = setup({
    reads: [snap(0), lost(), new AttendanceError(401, false), new AttendanceError(403, false)]
  });
  await session.refresh();
  await session.refresh();
  assert.equal(session.getState().stale, true);
  assert.ok(session.getState().attendance);
  await session.refresh();
  assert.equal(counts.expired, 1);
  await session.refresh();
  assert.equal(session.getState().load, "forbidden");
  assert.equal(session.getState().attendance, null);
});

test("the client never sends one account's punch with another account's token", async () => {
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return Response.json(snap(0));
  };
  const user = (uid: string) => ({ uid, getIdToken: async () => `token-${uid}` });
  const expired = (error: unknown) => error instanceof AttendanceError && error.status === 401 && !error.ambiguous;
  try {
    await assert.rejects(createAttendanceApi("ana", () => user("beto")).read(), expired);
    let current = user("ana");
    current.getIdToken = async () => {
      current = user("beto");
      return "token-ana";
    };
    await assert.rejects(createAttendanceApi("ana", () => current).read(), expired);
    assert.equal(requests, 0);
    assert.equal((await createAttendanceApi("ana", () => user("ana")).read()).revision, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("only outcomes that may have been recorded are ambiguous", async () => {
  const original = globalThis.fetch;
  const api = createAttendanceApi("ana", () => ({ uid: "ana", getIdToken: async () => "t" }));
  try {
    for (const [status, ambiguous] of [[400, false], [409, false], [429, true], [502, true], [504, true]] as const) {
      globalThis.fetch = async () => new Response("no json", { status });
      await assert.rejects(api.read(), (error: AttendanceError) => error.status === status && error.ambiguous === ambiguous);
    }
    globalThis.fetch = async () => new Response("<html>", { status: 200 });
    await assert.rejects(api.read(), (error: AttendanceError) => error.ambiguous);
  } finally {
    globalThis.fetch = original;
  }
});
