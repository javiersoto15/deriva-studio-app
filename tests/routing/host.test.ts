import assert from "node:assert/strict";
import test from "node:test";

import { NextRequest } from "next/server";

import { routeByHost } from "../../src/middleware/host";

function call(host: string, pathname: string) {
  const url = `https://${host}${pathname}`;
  const res = routeByHost(
    new NextRequest(new Request(url, { headers: { host } }))
  );
  return {
    status: res.status,
    location: res.headers.get("location"),
    rewrite: res.headers.get("x-middleware-rewrite"),
    surface: res.headers.get("x-middleware-override-headers")
      ? res.headers.get("x-middleware-request-x-deriva-surface")
      : null
  };
}

// --- The regression this file exists for -----------------------------------

test("apex /menu-ejecutivo is served, not redirected", () => {
  const res = call("derivastudio.cl", "/menu-ejecutivo");

  assert.equal(res.status, 200, "must not be a 302");
  assert.equal(res.location, null, "must not carry a Location header");
  assert.equal(res.rewrite, null, "landing routes pass through, not rewrite");
  assert.equal(res.surface, "landing");
});

test("apex /menu-ejecutivo nested paths ride along", () => {
  const res = call("derivastudio.cl", "/menu-ejecutivo/hoy");

  assert.equal(res.status, 200);
  assert.equal(res.location, null);
});

test("the /menu prefix alone never covered /menu-ejecutivo", () => {
  // Guards the actual bug: an exact-or-slash matcher means sibling top-level
  // routes must each be registered. If someone removes the explicit entry,
  // this fails instead of silently 302-ing production traffic to `/`.
  const res = call("derivastudio.cl", "/menu-ejecutivowrong");
  assert.equal(res.status, 302, "prefix matching must stay exact-or-slash");
  assert.equal(res.location, "https://derivastudio.cl/");
});

// --- Existing behaviour that must not regress -------------------------------

test("apex /menu is unchanged", () => {
  const res = call("derivastudio.cl", "/menu");
  assert.equal(res.status, 200);
  assert.equal(res.location, null);
  assert.equal(res.surface, "landing");
});

test("apex /menu nested detail routes are unchanged", () => {
  assert.equal(call("derivastudio.cl", "/menu/espresso").status, 200);
});

test("apex root and other landing routes are unchanged", () => {
  for (const path of ["/", "/sala", "/abierto", "/resenas", "/privacidad", "/menu-display", "/eventos"]) {
    assert.equal(call("derivastudio.cl", path).status, 200, path);
  }
});

test("apex still bounces companion paths home", () => {
  const res = call("derivastudio.cl", "/cartera");
  assert.equal(res.status, 302);
  assert.equal(res.location, "https://derivastudio.cl/");
});

test("apex shared infra still passes", () => {
  for (const path of ["/robots.txt", "/sitemap.xml", "/llms.txt", "/brand/isotipo.svg"]) {
    assert.equal(call("derivastudio.cl", path).status, 200, path);
  }
});

test("app subdomain bounces /menu-ejecutivo to the companion root", () => {
  const res = call("app.derivastudio.cl", "/menu-ejecutivo");
  assert.equal(res.status, 302);
  assert.equal(res.location, "https://app.derivastudio.cl/inicio");
});

test("app subdomain sends the privacy page to the canonical landing host", () => {
  const res = call("app.derivastudio.cl", "/privacidad?locale=en");
  assert.equal(res.status, 302);
  assert.equal(res.location, "https://derivastudio.cl/privacidad?locale=en");
});

test("app subdomain does not allow nested landing paths", () => {
  const res = call("app.derivastudio.cl", "/privacidad/detalle");
  assert.equal(res.status, 302);
  assert.equal(res.location, "https://app.derivastudio.cl/inicio");
});

test("app subdomain companion routes are unchanged", () => {
  const res = call("app.derivastudio.cl", "/cartera");
  assert.equal(res.status, 200);
  assert.equal(res.surface, "companion");
});

test("preview and local hosts serve /menu-ejecutivo without gating", () => {
  for (const host of [
    "localhost:3000",
    "127.0.0.1:3000",
    "deriva-studio-abc123.vercel.app"
  ]) {
    const res = call(host, "/menu-ejecutivo");
    assert.equal(res.status, 200, host);
    assert.equal(res.location, null, host);
    assert.equal(res.surface, "landing", host);
  }
});

test("preview /app prefix fallback is unchanged", () => {
  const res = call("localhost:3000", "/app/cartera");
  assert.equal(res.status, 200);
  assert.ok(res.rewrite?.endsWith("/cartera"), res.rewrite ?? "no rewrite");
});

// app/icon.tsx serves the (Fiestas-Patrias-aware) favicon at /icon on every
// host. It replaced the static /icon.svg — the allowlist must follow.
test("/icon is shared infra on the apex and the companion host", () => {
  for (const host of ["derivastudio.cl", "app.derivastudio.cl"]) {
    const r = call(host, "/icon");
    assert.equal(r.status, 200, `${host} should serve /icon`);
    assert.equal(r.location, null);
  }
});

// --- /promo (Trading Fest flyer QR, printed) -------------------------------

test("apex /promo?evento=tgc is served on the landing surface", () => {
  const res = call("derivastudio.cl", "/promo?evento=tgc");
  assert.equal(res.status, 200);
  assert.equal(res.location, null);
  assert.equal(res.rewrite, null);
  assert.equal(res.surface, "landing");
});

test("app host no longer serves /promo as shared infra", () => {
  const res = call("app.derivastudio.cl", "/promo?evento=tgc");
  assert.equal(res.status, 302);
});

// --- /ruleta (Trading Fest roulette, emailed links) -------------------------

test("apex /ruleta is served on the landing surface", () => {
  const res = call("derivastudio.cl", "/ruleta");
  assert.equal(res.status, 200);
  assert.equal(res.location, null);
  assert.equal(res.surface, "landing");
});

test("app host does not serve /ruleta", () => {
  const res = call("app.derivastudio.cl", "/ruleta");
  assert.equal(res.status, 302);
});

// --- Staff dashboard -------------------------------------------------------

test("/staff is served in place, never rewritten to itself", () => {
  for (const host of ["localhost:3000", "127.0.0.1:18477", "x.vercel.app"]) {
    const res = call(host, "/staff");
    assert.equal(res.status, 200, host);
    assert.equal(res.rewrite, null, host);
    assert.equal(res.surface, "staff", host);
  }
});

test("admin serves the staff dashboard, attendance API and stock on one origin", () => {
  for (const path of ["/staff", "/api/staff/attendance", "/stock", "/stock-cocina", "/stock-salon"]) {
    const res = call("admin.derivastudio.cl", path);
    assert.equal(res.location, null);
    assert.equal(res.rewrite, null);
    assert.equal(res.surface, "admin");
  }
  assert.equal(new URL(call("admin.derivastudio.cl", "/").rewrite ?? "").pathname, "/match-up");
});

test("legacy dashboard bookmarks redirect to admin without forwarding query data", () => {
  for (const path of ["/", "/staff?from=stock"]) {
    const res = call("staff.derivastudio.cl", path);
    assert.equal(res.status, 302);
    assert.equal(res.location, "https://admin.derivastudio.cl/staff");
  }
  const stock = call("staff.derivastudio.cl", "/stock-salon");
  assert.equal(stock.rewrite, null);
  assert.equal(stock.surface, "staff");
});

test("preview staff subpaths keep their prefix rewrite", () => {
  assert.equal(new URL(call("localhost:3000", "/staff/stock").rewrite ?? "").pathname, "/stock");
});
