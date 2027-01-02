import assert from "node:assert/strict";
import test from "node:test";
import type { Reconciliation } from "../../app/(admin)/miembros/_components/data";
import {
  beginRequest,
  changedFacts,
  completeRequest,
  deletionActions,
  deletionFailure,
  deletionStage,
  NOTE_MAX,
  outcomeUnknown,
  recoverRequest,
  resolveFailure,
  resolveRequest,
  reviewReason
} from "../../app/(admin)/miembros/_components/queueLogic";

const reconciliation: Reconciliation = {
  claim_id: "claim_1",
  member_id: "mem_1",
  receipt: "TXAB12CD34",
  awarded_points: 236,
  last_refunded_clp: 11800,
  target_invalidated_points: 118,
  reversed_points: 52,
  flagged_points: 66,
  status: "review_required",
  review_reason: "insufficient_unused_points",
  checked_at: "2026-12-30T14:32:07.123456Z"
};

test("resolving sends checked_at exactly as the server gave it", () => {
  for (const checked_at of ["2026-12-30T14:32:07.123456Z", "2026-12-30T11:32:07-03:00", "2026-12-30T14:32:07Z"]) {
    const request = resolveRequest({ checked_at }, "Revisado");
    assert.ok("body" in request);
    assert.equal(request.body.checked_at, checked_at);
    assert.equal(JSON.stringify(request.body), JSON.stringify({ resolution: "reviewed", note: "Revisado", checked_at }));
  }
});

test("the note is trimmed and must be 1 to 1000 characters after trimming", () => {
  assert.deepEqual(resolveRequest(reconciliation, "  hablé con caja \n"), { body: { resolution: "reviewed", note: "hablé con caja", checked_at: reconciliation.checked_at } });
  assert.ok("error" in resolveRequest(reconciliation, "   \n "));
  assert.ok("body" in resolveRequest(reconciliation, ` ${"a".repeat(NOTE_MAX)} `));
  assert.ok("error" in resolveRequest(reconciliation, "a".repeat(NOTE_MAX + 1)));
});

test("a case without checked_at cannot be resolved, rather than sending a made-up time", () => {
  assert.ok("error" in resolveRequest({ checked_at: undefined }, "nota"));
  assert.ok("error" in resolveRequest({ checked_at: "" }, "nota"));
});

test("review reasons read as plain Spanish, with a fallback that keeps the unknown code", () => {
  assert.match(reviewReason("provider_refund_amount_unknown"), /SumUp no informa cuánto se devolvió/);
  assert.match(reviewReason("insufficient_unused_points"), /ya usó parte de estos puntos/);
  assert.match(reviewReason("brand_new_reason"), /no reconoce \(brand_new_reason\)/);
  assert.match(reviewReason(undefined), /no indicó el motivo/);
  assert.match(reviewReason("  "), /no indicó el motivo/);
});

test("after a conflict the changed facts are named", () => {
  assert.deepEqual(changedFacts(reconciliation, reconciliation), []);
  assert.deepEqual(
    changedFacts(reconciliation, { ...reconciliation, flagged_points: 30, reversed_points: 88, checked_at: "2027-01-01T08:00:00Z" }),
    ["puntos sin revertir", "puntos revertidos", "fecha de comprobación"]
  );
  assert.deepEqual(changedFacts(reconciliation, { ...reconciliation, status: "resolved" }), ["estado"]);
});

test("a lost reply is reported as unknown, never as not saved", () => {
  for (const status of [0, 500, 502, 503]) {
    assert.equal(outcomeUnknown(status), true);
    assert.match(resolveFailure(status), /No sabemos si se guardó/);
    assert.doesNotMatch(resolveFailure(status), /No se guardó nada|No se registró nada/);
    for (const action of ["take", "release", "begin", "complete", "recover"] as const) {
      assert.match(deletionFailure(action, status), /No sabemos si quedó registrado/);
      assert.doesNotMatch(deletionFailure(action, status), /No se registró|No quedó en curso/);
    }
  }
  for (const status of [400, 401, 403, 404, 409]) assert.equal(outcomeUnknown(status), false);
  assert.match(deletionFailure("begin", 0), /repetirlo es seguro/);
  assert.match(deletionFailure("begin", 0), /No elimines nada hasta verlo en curso/);
  assert.match(deletionFailure("complete", 503), /es probable que la constancia sí se haya registrado/);
});

test("deletion stages follow take, begin, complete", () => {
  assert.equal(deletionStage({}), "open");
  assert.equal(deletionStage({ assignment_id: "as_1" }), "taken");
  assert.equal(deletionStage({ assignment_id: "as_1", processing_at: "2027-01-01T10:00:00Z" }), "processing");
});

test("actions follow the server's word on whose case it is", () => {
  const taken = { assignment_id: "as_1", assigned_to: "stf_1" };
  const processing = { ...taken, processing_at: "2027-01-01T10:00:00Z" };
  assert.deepEqual(deletionActions({ assigned_to_me: false, can_recover: false }), ["take"]);
  assert.deepEqual(deletionActions({ ...taken, assigned_to_me: true, can_recover: false }), ["begin", "release"]);
  assert.deepEqual(deletionActions({ ...processing, assigned_to_me: true, can_recover: true }), ["complete"]);
  assert.deepEqual(deletionActions({ ...taken, assigned_to_me: false, can_recover: false }), []);
  assert.deepEqual(deletionActions({ ...processing, assigned_to_me: false, can_recover: true }), ["recover"]);
  // Flags missing: offer the assignee's steps and let the 409 explain; never recover.
  assert.deepEqual(deletionActions(taken), ["begin", "release"]);
  assert.deepEqual(deletionActions(processing), ["complete"]);
  // Release is never offered once the deletion has begun.
  for (const flags of [{}, { assigned_to_me: true }, { assigned_to_me: false, can_recover: true }]) {
    assert.equal(deletionActions({ ...processing, ...flags }).includes("release"), false);
    assert.equal(deletionActions({ ...processing, ...flags }).includes("begin"), false);
    assert.equal(deletionActions({ ...taken, ...flags }).includes("complete"), false);
  }
});

test("begin needs a taken request and an explicit tick, and sends only the assignment", () => {
  assert.deepEqual(beginRequest({ assignment_id: "as_1" }, true), { body: { assignment_id: "as_1" } });
  assert.ok("error" in beginRequest({ assignment_id: "as_1" }, false));
  assert.ok("error" in beginRequest({}, true));
  assert.ok("error" in beginRequest({ assignment_id: "as_1", processing_at: "2027-01-01T10:00:00Z" }, true));
});

test("complete needs begin first and an explicit attestation", () => {
  const begun = { assignment_id: "as_1", processing_at: "2027-01-01T10:00:00Z" };
  assert.deepEqual(completeRequest(begun, true), { body: { assignment_id: "as_1", attested: true } });
  assert.ok("error" in completeRequest(begun, false));
  assert.ok("error" in completeRequest({ assignment_id: "as_1" }, true));
  assert.ok("error" in completeRequest({ processing_at: begun.processing_at }, true));
  // A truthy value that is not the person's own tick does not count.
  assert.ok("error" in completeRequest(begun, "yes" as unknown as boolean));
});

test("recover is sent only when the server allows it and the person confirmed", () => {
  assert.deepEqual(recoverRequest({ assignment_id: "as_3", can_recover: true }, true), { body: { assignment_id: "as_3" } });
  assert.ok("error" in recoverRequest({ assignment_id: "as_3", can_recover: true }, false));
  assert.ok("error" in recoverRequest({ assignment_id: "as_3", can_recover: false }, true));
  assert.ok("error" in recoverRequest({ assignment_id: "as_3" }, true));
  assert.ok("error" in recoverRequest({ can_recover: true }, true));
});

test("a 404 covers both withdrawn and completed; a 409 says it may be someone else's", () => {
  for (const action of ["take", "release", "begin", "complete", "recover"] as const) {
    assert.match(deletionFailure(action, 404), /el miembro la retiró o alguien ya dejó constancia/);
  }
  assert.match(deletionFailure("begin", 404), /No elimines nada/);
  assert.match(deletionFailure("begin", 409), /No elimines nada/);
  assert.match(deletionFailure("complete", 409), /cambió o la tiene otra persona/);
  assert.match(deletionFailure("release", 409), /ya está en curso o la tiene otra persona/);
  assert.match(deletionFailure("recover", 403), /Solo dirección/);
});
