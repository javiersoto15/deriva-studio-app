import assert from "node:assert/strict";
import test from "node:test";
import { AttendanceError, createAttendanceApi } from "../../src/staff/client";
import { normalizeExceptions, ReviewSession, type LocationException, type ReviewDecision } from "../../src/staff/review";

const entry = (id: string, name: string): LocationException => ({
  id, name, clock_in: "2026-12-28T11:02:00Z", location_check: "outside", location_status: "captured", distance_m: 420, accuracy_m: 35
});
const beto = entry("e1", "Beto");
const caro = entry("e2", "Caro");
const lost = () => new AttendanceError(null, true);

type Step<T> = T | Error | Promise<T>;

function setup(reads: Step<LocationException[]>[], reviews: Step<ReviewDecision>[] = []) {
  const sent: unknown[][] = [];
  const counts = { expired: 0 };
  const take = async <T>(queue: Step<T>[]): Promise<T> => {
    assert.ok(queue.length, "unexpected request");
    const next = queue.shift() as Step<T>;
    if (next instanceof Error) throw next;
    return next;
  };
  const session = new ReviewSession({
    api: {
      exceptions: () => take(reads),
      review: (...args) => {
        sent.push(args);
        return take(reviews);
      }
    },
    onSessionExpired: () => void (counts.expired += 1)
  });
  return { session, sent, counts, reads };
}

const ids = (session: ReviewSession) => session.getState().items.map((item) => item.id);

test("a saved decision is trimmed, read back, and says the punch stands", async () => {
  const { session, sent, reads } = setup([[beto, caro], [caro]], ["rejected"]);
  await session.refresh();
  await session.decide("e1", "rejected", "  Estaba en otra comuna \n");
  assert.deepEqual(sent, [["e1", "rejected", "Estaba en otra comuna"]]);
  assert.equal(reads.length, 0, "the queue was read back");
  assert.deepEqual(ids(session), ["e2"]);
  assert.match(session.getState().notice?.text ?? "", /Ubicación de Beto rechazada. Su entrada sigue registrada/);
});

test("blank, oversized and unknown reviews are never sent, nor two at once", async () => {
  let finish!: (value: ReviewDecision) => void;
  const { session, sent } = setup([[beto, caro], [caro]], [new Promise<ReviewDecision>((done) => (finish = done))]);
  await session.refresh();
  await session.decide("e1", "approved", " \n ");
  await session.decide("e1", "approved", "x".repeat(501));
  await session.decide("nope", "approved", "ok");
  assert.equal(sent.length, 0);
  const first = session.decide("e1", "approved", "x".repeat(500));
  await session.decide("e2", "approved", "ok");
  finish("approved");
  await first;
  assert.equal(sent.length, 1);
});

test("a stale entry leaves the queue without claiming our decision", async () => {
  const { session } = setup([[beto, caro], [caro]], [new AttendanceError(409, false)]);
  await session.refresh();
  await session.decide("e1", "approved", "ok");
  assert.deepEqual(ids(session), ["e2"]);
  assert.equal(session.getState().notice?.tone, "problem");
  assert.match(session.getState().notice?.text ?? "", /ya estaba revisada/);
});

test("a lost answer is settled by reading the queue, never assumed", async () => {
  const gone = setup([[beto], []], [lost()]);
  await gone.session.refresh();
  await gone.session.decide("e1", "approved", "ok");
  assert.deepEqual(ids(gone.session), []);
  assert.match(gone.session.getState().notice?.text ?? "", /no pudimos confirmar si fue con tu decisión/);

  const still = setup([[beto], [beto]], [lost()]);
  await still.session.refresh();
  await still.session.decide("e1", "approved", "ok");
  assert.match(still.session.getState().failure?.text ?? "", /no aparece guardada/);

  const offline = setup([[beto], lost()], [lost()]);
  await offline.session.refresh();
  await offline.session.decide("e1", "approved", "ok");
  assert.match(offline.session.getState().failure?.text ?? "", /No sabemos si tu decisión quedó guardada/);
  assert.deepEqual(ids(offline.session), ["e1"]);
  assert.equal(offline.session.getState().deciding, null);
});

test("a read that began before a decision cannot bring the entry back", async () => {
  let finish!: (value: LocationException[]) => void;
  const { session } = setup([[beto], new Promise<LocationException[]>((done) => (finish = done)), []], ["approved"]);
  await session.refresh();
  const slow = session.refresh();
  await session.decide("e1", "approved", "ok");
  finish([beto]);
  await slow;
  assert.deepEqual(ids(session), []);
});

test("losing access clears everyone's data, and an expired session signs out", async () => {
  const { session, counts } = setup([[beto], new AttendanceError(403, false), new AttendanceError(401, false)]);
  await session.refresh();
  await session.refresh();
  assert.equal(session.getState().load, "forbidden");
  assert.deepEqual(ids(session), []);
  await session.refresh();
  assert.equal(counts.expired, 1);
});

test("a disposed session ignores late answers from the previous account", async () => {
  let finish!: (value: LocationException[]) => void;
  const { session } = setup([new Promise<LocationException[]>((done) => (finish = done))]);
  const loading = session.refresh();
  session.dispose();
  finish([beto]);
  await loading;
  assert.deepEqual(ids(session), []);
});

test("the client binds reviews to the account and checks the confirmed decision", async () => {
  const original = globalThis.fetch;
  const urls: string[] = [];
  let answer: unknown = { review_status: "approved" };
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return Response.json(answer);
  };
  const user = (uid: string) => ({ uid, getIdToken: async () => "t" });
  try {
    const other = createAttendanceApi("jefa", () => user("beto"));
    await assert.rejects(other.review("e1", "approved", "ok"), (error: AttendanceError) => error.status === 401);
    await assert.rejects(other.exceptions(), (error: AttendanceError) => error.status === 401);
    assert.equal(urls.length, 0);
    const api = createAttendanceApi("jefa", () => user("jefa"));
    assert.equal(await api.review("us_1:7", "approved", "ok"), "approved");
    assert.deepEqual(urls, ["/api/staff/attendance/exceptions/us_1%3A7"]);
    answer = { review_status: "rejected" };
    await assert.rejects(api.review("e1", "approved", "ok"), (error: AttendanceError) => error.ambiguous);
  } finally {
    globalThis.fetch = original;
  }
});

test("malformed queues are rejected instead of shown", () => {
  assert.deepEqual(normalizeExceptions({ exceptions: [] }), []);
  assert.throws(() => normalizeExceptions({}));
  assert.throws(() => normalizeExceptions({ exceptions: [{ ...beto, distance_m: "420" }] }));
  assert.throws(() => normalizeExceptions({ exceptions: [{ ...beto, id: "" }] }));
});
