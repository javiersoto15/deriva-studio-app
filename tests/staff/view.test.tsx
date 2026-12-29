import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaffDashboard } from "../../app/(staff)/staff/_components/StaffDashboard";
import type { Shift } from "../../src/staff/attendance";
import { INITIAL_STATE, type AttendanceState } from "../../src/staff/session";

const noop = () => {};
const base: Shift = { clock_in: "2026-12-28T11:02:00Z", location_status: "denied", worked_seconds: 9000, lunch_seconds: 0 };

function render(shifts: Shift[], patch: Partial<AttendanceState> = {}, role = "staff") {
  const state: AttendanceState = {
    ...INITIAL_STATE,
    load: "ready",
    attendance: { name: "Ana", role, now: "2026-12-28T13:32:00Z", revision: shifts.length, shifts },
    ...patch
  };
  return renderToStaticMarkup(
    createElement(StaffDashboard, {
      state, email: "ana@example.test", elapsedMs: 0, onPunch: noop, onRetry: noop, onRefresh: noop, onLeave: noop
    })
  );
}

test("the location notice appears with clock-in and nowhere else", () => {
  const off = render([]);
  assert.match(off, /Marcar entrada/);
  assert.match(off, /solo al marcar entrada/);
  assert.match(off, /tu entrada se registra\s+igual/);
  const working = render([base]);
  assert.doesNotMatch(working, /Marcar entrada|solo al marcar entrada/);
  assert.match(working, /Salir a colación/);
  assert.match(working, /Marcar salida/);
  assert.match(working, /2 h 30 min/);
});

test("lunch must end before clock-out, and there is only one", () => {
  const lunch = { ...base, lunch_start: "2026-12-28T13:00:00Z", lunch_seconds: 1920 };
  const during = render([lunch]);
  assert.match(during, /Volver de colación/);
  assert.doesNotMatch(during, />Marcar salida</);
  const after = render([{ ...lunch, lunch_end: "2026-12-28T13:32:00Z" }]);
  assert.match(after, />Marcar salida</);
  assert.doesNotMatch(after, /Salir a colación/);
});

test("an unconfirmed punch replaces every action with the same retry", () => {
  const html = render([], { unconfirmed: { action: "clock_in", request_id: "a", expected_revision: 0 } });
  assert.match(html, /No sabemos si tu entrada quedó registrada/);
  assert.match(html, />Reintentar</);
  assert.doesNotMatch(html, />Marcar entrada</);
});

test("links follow the role and blocked accounts see no attendance", () => {
  const kitchen = render([], {}, "kitchen_stock");
  assert.match(kitchen, /href="\/stock-cocina"/);
  assert.doesNotMatch(kitchen, /href="\/stock"|href="\/stock-salon"/);
  const forbidden = render([base], { load: "forbidden", attendance: null });
  assert.match(forbidden, /no registra jornada/);
  assert.doesNotMatch(forbidden, /Marcar/);
});

test("an abandoned shift is called out", () => {
  assert.match(render([{ ...base, clock_in: "2026-12-27T11:02:00Z" }]), /más de 16 horas abierto/);
  assert.doesNotMatch(render([base]), /más de 16 horas/);
});
