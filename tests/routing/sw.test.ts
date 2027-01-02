import assert from "node:assert/strict";
import test from "node:test";

import { isMemberAction, isFreshMenuRequest, isStockNetworkOnlyRequest } from "../../src/sw/routing";

test("stock API and stock pages stay network-only", () => {
  for (const path of ["/api/barra-stock/beans", "/api/barra-stock/beans/bean_abc/history", "/api/barra-stock/beans/bean_abc/menu-links", "/api/barra-stock/beans/bean_abc/adjustments"]) assert.equal(isStockNetworkOnlyRequest(path, ""), true);
  assert.equal(isStockNetworkOnlyRequest("/api/barra-stock", ""), true);
  assert.equal(isStockNetworkOnlyRequest("/api/barra-stock/items/menu%3Aespresso/adjustments", ""), true);
  assert.equal(isStockNetworkOnlyRequest("/stock", "document"), true);
  assert.equal(isStockNetworkOnlyRequest("/admin/stock", "document"), true);
  assert.equal(isStockNetworkOnlyRequest("/stock", ""), false);
  assert.equal(isStockNetworkOnlyRequest("/admin/stocking", "document"), false);
});

test("menu reads are network-only so stock-driven availability cannot be stale", () => {
  assert.equal(isFreshMenuRequest("/menu", "GET"), true);
  assert.equal(isFreshMenuRequest("/carta/espresso", "GET"), true);
  assert.equal(isFreshMenuRequest("/api/menu?locale=es-CL", "GET"), true);
  assert.equal(isFreshMenuRequest("/menu", "POST"), false);
  assert.equal(isFreshMenuRequest("/api/barra-stock", "GET"), false);
});

test("private member links bypass the navigation cache", () => {
  const action = (path: string) => isMemberAction(new URL(path, "https://app.derivastudio.cl"));
  for (const path of ["/verificar-email", "/inicio?oobCode=x", "/feedback/claim", "/feedback?order=claim"]) {
    assert.equal(action(path), true);
  }
  assert.equal(action("/feedback"), false);
});
