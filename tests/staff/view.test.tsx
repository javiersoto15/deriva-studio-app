import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaffDashboard } from "../../app/(staff)/staff/_components/StaffDashboard";
import type { Shift } from "../../src/staff/attendance";
import { canReview, INITIAL_REVIEW, type LocationException, type ReviewState } from "../../src/staff/review";
import { INITIAL_STATE, type AttendanceState } from "../../src/staff/session";

const noop = () => {};
const base: Shift = { clock_in: "2026-12-28T11:02:00Z", location_status: "denied", location_check: "unavailable", review_status: "not_required", worked_seconds: 9000, lunch_seconds: 0 };

function render(shifts: Shift[], patch: Partial<AttendanceState> = {}, role = "staff", review?: Partial<ReviewState>) {
  const state: AttendanceState = {
    ...INITIAL_STATE,
    load: "ready",
    attendance: { name: "Ana", role, now: "2026-12-28T13:32:00Z", revision: shifts.length, shifts },
    ...patch
  };
  return renderToStaticMarkup(
    createElement(StaffDashboard, {
      review: review && { state: { ...INITIAL_REVIEW, load: "ready", ...review }, onDecide: noop, onRefresh: noop },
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

const beto: LocationException = {
  id: "e1", name: "Beto", clock_in: "2026-12-28T11:02:00Z", location_check: "outside",
  location_status: "captured", distance_m: 1340, accuracy_m: 35
};

test("staff see their own review state and that the punch stands", () => {
  const pending = render([{ ...base, location_check: "outside", location_status: "captured", review_status: "pending" }]);
  assert.match(pending, /Ubicación en revisión/);
  assert.match(pending, /te ubicó fuera del local. Tu entrada ya está registrada/);
  assert.match(pending, /Marcar salida/);
  const rejected = render([{ ...base, review_status: "rejected" }]);
  assert.match(rejected, /Ubicación rechazada/);
  assert.match(rejected, /Tu entrada y tus horas siguen registradas/);
  assert.match(rejected, /no borra entradas ni cambia horas/);
  for (const html of [pending, rejected]) assert.doesNotMatch(html, /(entrada|turno|jornada) (rechazad|anulad|eliminad)/i);
});

test("the notice explains accuracy, single reading, review and retention", () => {
  const html = render([]);
  for (const text of [/margen de error/, /la lee una vez/, /revisa la ubicación/, /piloto interno/, /45 días/]) assert.match(html, text);
});

test("only managers and owners get the queue", () => {
  assert.deepEqual(
    ["owner", "manager", "staff", "kitchen_stock", "salon_stock", undefined].map(canReview),
    [true, true, false, false, false, false]
  );
  assert.doesNotMatch(render([base]), /por revisar/);
  assert.doesNotMatch(render([], {}, "manager", { load: "forbidden" }), /por revisar/);
});

test("a queue entry shows what the browser measured and requires a reason", () => {
  const html = render([], {}, "manager", { items: [beto] });
  assert.match(html, /1 ubicación por revisar/);
  assert.match(html, /Fuera del local<\/strong> · a unos 1,3 km, margen ±35 m/);
  assert.match(html, /<textarea[^>]*required[^>]*maxLength="500"/i);
  assert.match(html, /Aprobar ubicación/);
  assert.match(html, /Rechazar ubicación/);
  assert.match(html, /la entrada y las horas quedan registradas en ambos casos/);
  const refused = render([], {}, "owner", {
    items: [{ ...beto, location_check: "unavailable", location_status: "denied", distance_m: undefined, accuracy_m: undefined }]
  });
  assert.match(refused, /No compartió su ubicación<\/strong><\/p>/);
});

test("an uncertain check never blames the reading: earlier clock-ins were marked uncertain in bulk", () => {
  const html = render([{ ...base, location_check: "uncertain", location_status: "captured", review_status: "pending" }], {}, "manager", {
    items: [{ ...beto, location_check: "uncertain", distance_m: 12, accuracy_m: 8 }]
  });
  assert.match(html, /no alcanza para confirmar que estabas en el local/);
  assert.match(html, /Sin confirmar en el local<\/strong> · a unos 12 m, margen ±8 m/);
  assert.doesNotMatch(html, /poco precis|imprecisa/);
});

test("a recorded lunch is labelled where phones hide the column titles", () => {
  const lunch = { ...base, lunch_start: "2026-12-28T13:00:00Z", lunch_end: "2026-12-28T13:32:00Z", lunch_seconds: 1920 };
  assert.match(render([lunch]), /aria-hidden="true">Colación <\/span>32 min/);
  assert.doesNotMatch(render([base]), /Colación <\/span>/);
});

test("the clock-in button is described by the whole location notice", () => {
  const html = render([]);
  const ids = /aria-describedby="([^"]+)"/.exec(html)![1].split(" ");
  assert.equal(ids.length, 2);
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(html.indexOf("la lee una vez") < html.indexOf("Marcar entrada<"));
});
