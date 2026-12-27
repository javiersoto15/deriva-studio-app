import assert from "node:assert/strict";
import test from "node:test";

import { isPublicApiPath } from "../../src/api/public-paths";

test("only the unauthenticated menu and public routes skip the session", () => {
  for (const path of ["/menu", "/menu?locale=en", "/menu/items/x?locale=en", "/menu/origins/x", "/public/menu"]) {
    assert.equal(isPublicApiPath(path), true, path);
  }
  for (const path of ["/me", "/me/menu", "/me/rewards?locale=en", "/members/{member_id}/favorites", "/menus", "/staff/lookup", "/publicity"]) {
    assert.equal(isPublicApiPath(path), false, path);
  }
});
