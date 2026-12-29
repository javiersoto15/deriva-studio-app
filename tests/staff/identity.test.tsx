import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionBar } from "../../app/(staff)/staff/_components/SessionBar";
import { StaffDashboard } from "../../app/(staff)/staff/_components/StaffDashboard";
import { AttendanceSession, INITIAL_STATE } from "../../src/staff/session";

const noop = () => {};
const NOW = "2026-12-29T16:00:00Z";
const bar = (attendance: { name: string; role: string } | null, email = "ana@example.test") =>
  renderToStaticMarkup(<SessionBar attendance={attendance} email={email} onLeave={noop} />);

test("the bar names the signed-in person and role, right before Salir", () => {
  assert.match(bar({ name: "Ana", role: "staff" }), /<strong>Ana<\/strong> <span>Tu sesión · Staff<\/span><\/p><button[^>]*>Salir/);
  assert.match(bar({ name: "Eva", role: "owner" }), /<strong>Eva<\/strong> <span>Tu sesión · Dirección</);
  assert.doesNotMatch(bar({ name: "Ana", role: "staff" }), /ana@example/);
});

test("the session email stands in while loading, without access, or when the name is blank", () => {
  assert.match(bar(null), /<strong>ana@example\.test<\/strong> <span>Tu sesión</);
  assert.match(bar({ name: "  ", role: "staff" }), /<strong>ana@example\.test<\/strong> <span>Tu sesión · Staff</);
  assert.doesNotMatch(bar(null, ""), /<strong>/);
  assert.match(bar({ name: "Ana", role: "otro" }), /<span>Tu sesión<\/span>/);
});

test("initials mark the person and stay out of the accessible name", () => {
  const mark = (name: string, email?: string) => /aria-hidden="true">([^<]+)<\/span><p/.exec(bar({ name, role: "staff" }, email))?.[1];
  assert.equal(mark("María Fernanda Hernández"), "MF");
  assert.equal(mark("  álvaro "), "Á");
  assert.equal(mark("", "ana@example.test"), "A");
  assert.equal(mark("", ""), undefined);
});

test("a finished session leaves no name behind, even if its read lands late", async () => {
  let answer: (value: never) => void = noop;
  const attendance = { name: "Ana", role: "staff", now: NOW, revision: 0, shifts: [] };
  const session = new AttendanceSession({
    api: { read: () => new Promise((resolve) => (answer = resolve)) } as never,
    locate: noop as never,
    onSessionExpired: noop
  });
  const reading = session.refresh();
  answer(attendance as never);
  await reading;
  assert.match(bar(session.getState().attendance), /<strong>Ana</);
  const late = session.refresh();
  session.dispose();
  answer(attendance as never);
  await late;
  assert.match(bar(session.getState().attendance, "beto@example.test"), /<strong>beto@example\.test</);
});

test("page headings carry only the date, so no second name competes with the bar", () => {
  const html = renderToStaticMarkup(
    <StaffDashboard
      state={{ ...INITIAL_STATE, load: "ready", attendance: { name: "Ana", role: "staff", now: NOW, revision: 0, shifts: [] } }}
      email="" elapsedMs={0} onPunch={noop} onRetry={noop} onRefresh={noop} onLeave={noop}
    />
  );
  assert.match(html, /stock-heading__meta">[^<·]*29 de diciembre</);
  assert.doesNotMatch(html, /Ana/);
  assert.match(html, /Marcar entrada/);
});
