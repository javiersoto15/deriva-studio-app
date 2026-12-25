import type { PublicMenuView } from "./server";

// Rules for painting a saved carta first and the live one over it. Pure, so the
// server fetchers, the client carta and the tests share them.

/** The last good carta, as painted in the prerendered shell. */
export type CachedPublicMenu = { menu: PublicMenuView; fetchedAt: number };

/** What the live read answered; `menu` is null when it failed. */
export type LiveMenuResult = { menu: PublicMenuView | null; at: number };

/** When the live read fails, the oldest saved carta that may stand in for it.
 *  Short on purpose: prices and sold-out dishes must never lag for long. */
export const CACHED_MENU_MAX_AGE_MS = 5 * 60 * 1000;

/** The carta to show, or null for "no disponible". */
export function currentMenu(cached: CachedPublicMenu, live: LiveMenuResult | null): PublicMenuView | null {
  if (!live) return cached.menu;
  if (live.menu) return live.menu;
  return live.at - cached.fetchedAt <= CACHED_MENU_MAX_AGE_MS ? cached.menu : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isNamedList = (value: unknown, name: "name" | "label") =>
  value == null || (Array.isArray(value) && value.every((v) => isRecord(v) && typeof v.id === "string" && typeof v[name] === "string"));

/** A 200 can still carry an error object or half a payload. Checks the parts the carta cannot render without. */
export function isPublicMenuView(value: unknown): value is PublicMenuView {
  return (
    isRecord(value) &&
    Array.isArray(value.sections) &&
    value.sections.every(
      (s) =>
        isRecord(s) &&
        typeof s.id === "string" &&
        typeof s.title === "string" &&
        isNamedList(s.items, "name") &&
        isNamedList(s.subgroups, "label") &&
        ((s.subgroups ?? []) as Record<string, unknown>[]).every((g) => Array.isArray(g.items) && isNamedList(g.items, "name"))
    )
  );
}

/** An empty carta is a valid answer, but never one to save over a real one. */
export function hasDishes(menu: PublicMenuView): boolean {
  return menu.sections.some((s) => s.items?.length || s.subgroups?.some((g) => g.items.length));
}

/**
 * The saved carta for this render. Bots and cold instances render per request,
 * where a failed read must be the "no disponible" message, not a 500.
 * `requestTime` (Next's `connection`) tells the cases apart: while the shell is
 * being refreshed it never resolves, so the refresh fails and the last good
 * shell stays.
 */
export async function readSavedCarta(
  read: () => Promise<CachedPublicMenu | null>,
  requestTime: () => Promise<void>
): Promise<CachedPublicMenu | "unavailable" | null> {
  try {
    return await read();
  } catch {
    await requestTime();
    return "unavailable";
  }
}
