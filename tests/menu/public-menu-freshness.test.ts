import assert from "node:assert/strict";
import test from "node:test";

import {
  CACHED_MENU_MAX_AGE_MS,
  currentMenu,
  hasDishes,
  isPublicMenuView,
  readSavedCarta
} from "../../src/api/public-menu-freshness";
import type { PublicMenuView } from "../../src/api/server";

const carta = (name: string) => ({ name, sections: [] }) as unknown as PublicMenuView;
const saved = { menu: carta("saved"), fetchedAt: 1_000 };

test("the saved carta shows until the live read answers, whatever its age", () => {
  assert.equal(currentMenu(saved, null), saved.menu);
});

test("a live carta always wins", () => {
  const live = carta("live");
  assert.equal(currentMenu(saved, { menu: live, at: 2_000 }), live);
});

test("a failed live read keeps a recent saved carta and drops an old one", () => {
  assert.equal(currentMenu(saved, { menu: null, at: 1_000 + CACHED_MENU_MAX_AGE_MS }), saved.menu);
  assert.equal(currentMenu(saved, { menu: null, at: 1_001 + CACHED_MENU_MAX_AGE_MS }), null);
});

test("accepts a real payload shape", () => {
  const item = { id: "espresso", name: "Espresso" };
  assert.equal(isPublicMenuView({ sections: [] }), true);
  assert.equal(isPublicMenuView({ sections: [{ id: "a", title: "A", items: [item], subgroups: [{ id: "g", label: "G", items: [item] }] }] }), true);
});

test("rejects 200 bodies the carta cannot render", () => {
  for (const body of [
    null,
    "ok",
    [],
    {},
    { error: "internal" },
    { sections: {} },
    { sections: [null] },
    { sections: [{ id: "a" }] },
    { sections: [{ id: "a", title: "A", items: [{ id: "x" }] }] },
    { sections: [{ id: "a", title: "A", subgroups: [{ id: "g", label: "G" }] }] }
  ]) {
    assert.equal(isPublicMenuView(body), false, JSON.stringify(body));
  }
});

test("only a carta with dishes is worth saving", () => {
  const section = (extra: object) => ({ sections: [{ id: "a", title: "A", ...extra }] }) as unknown as PublicMenuView;
  const item = { id: "espresso", name: "Espresso" };
  assert.equal(hasDishes(carta("empty")), false);
  assert.equal(hasDishes(section({})), false);
  assert.equal(hasDishes(section({ items: [], subgroups: [{ id: "g", label: "G", items: [] }] })), false);
  assert.equal(hasDishes(section({ items: [item] })), true);
  assert.equal(hasDishes(section({ subgroups: [{ id: "g", label: "G", items: [item] }] })), true);
});

test("a failed saved read is a message per request, and no page at all in a shell refresh", async () => {
  const fail = () => Promise.reject(new Error("backend down"));
  assert.equal(await readSavedCarta(async () => saved, fail), saved, "a good read never asks");
  assert.equal(await readSavedCarta(fail, async () => {}), "unavailable");
  const refresh = readSavedCarta(fail, () => new Promise(() => {}));
  assert.equal(await Promise.race([refresh, new Promise((r) => setTimeout(r, 20, "still pending"))]), "still pending");
});
