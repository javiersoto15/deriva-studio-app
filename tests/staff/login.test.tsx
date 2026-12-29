import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Login } from "../../app/(staff)/staff/_components/Login";
import { StaffDashboard } from "../../app/(staff)/staff/_components/StaffDashboard";
import { createAttendanceApi } from "../../src/staff/client";
import { googleProvider, loginMessage } from "../../src/staff/login";
import { AttendanceSession, INITIAL_STATE } from "../../src/staff/session";

const noop = () => {};

const refused = (google: boolean) =>
  renderToStaticMarkup(
    <StaffDashboard
      state={{ ...INITIAL_STATE, load: "forbidden" }} email="ana@example.com" google={google} elapsedMs={0}
      onPunch={noop} onRetry={noop} onRefresh={noop} onLeave={noop}
    />
  );

test("Google sits beside the password form and never submits it", () => {
  const html = renderToStaticMarkup(
    <Login message="" onMessage={noop} onPassword={async () => {}} onGoogle={async () => {}} />
  );
  assert.match(html, /autoComplete="current-password"/i);
  assert.match(html, /<button type="submit"[^>]*>Entrar</);
  assert.match(html, /<\/form>.*<button type="button"[^>]*>.*Continuar con Google</);
});

test("Google always asks which account to use", () => {
  assert.equal(googleProvider().providerId, "google.com");
  assert.deepEqual(googleProvider().getCustomParameters(), { prompt: "select_account" });
});

test("closing the Google window is not an error; every other failure says what to do", () => {
  const message = (code: string) => loginMessage({ code });
  assert.equal(message("auth/popup-closed-by-user"), "");
  assert.equal(message("auth/cancelled-popup-request"), "");
  assert.match(message("auth/popup-blocked"), /Permítela/);
  for (const code of ["account-exists-with-different-credential", "operation-not-allowed", "unauthorized-domain"])
    assert.match(message(`auth/${code}`), /correo y contraseña/, code);
  assert.match(message("auth/user-disabled"), /encargado/);
  assert.match(message("auth/internal-error"), /Inténtalo de nuevo/);
  assert.match(loginMessage(null), /Inténtalo de nuevo/);
});

test("a Google account without a staff role is refused in plain Spanish, with a way out", () => {
  const html = refused(true);
  assert.match(html, /Esta cuenta de Google no tiene acceso al staff/);
  assert.match(html, /ana@example.com/);
  assert.match(html, /no crea un perfil de staff/);
  assert.match(html, /Entrar con otra cuenta/);
  assert.doesNotMatch(html, /Marcar entrada|Stock de barra/);
  assert.doesNotMatch(refused(false), /Google/);
});

test("the server's role decides: a refused account sends one read and nothing that creates a profile", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async (url, init) => {
    calls.push(`${init?.method} ${url}`);
    return Response.json({ message: "not allowed" }, { status: 403 });
  };
  try {
    const session = new AttendanceSession({
      api: createAttendanceApi("google-uid", () => ({ uid: "google-uid", getIdToken: async () => "t" })),
      locate: async () => assert.fail("location must not be read"),
      onSessionExpired: () => assert.fail("a refusal is not an expired session")
    });
    await session.refresh();
    assert.equal(session.getState().load, "forbidden");
    await session.punch("clock_in");
    assert.deepEqual(calls, ["GET /api/staff/attendance"]);
  } finally {
    globalThis.fetch = original;
  }
});
