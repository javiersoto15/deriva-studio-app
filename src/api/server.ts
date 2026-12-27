import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { components } from "./schema";
import { groupMenuItems, type MenuView } from "./menu-grouping";
import type { ItemDetail, OriginCardView } from "./hooks";
import { hasDishes, isPublicMenuView, type CachedPublicMenu } from "./public-menu-freshness";
import { DEFAULT_BACKEND_LOCALE, type BackendLocale } from "../i18n/locale";
import { getSeasonLabel } from "../lib/edition";

// Phase 2B.2 — Node-side fetcher for the customer carta routes.
//
// These helpers run inside React Server Components and Next 16 Cache Components.
// They are tagged with `'menu'` (plus a per-item / per-origin tag) so any future
// admin menu-edit Server Action can bust the cache with
// `revalidateTag('menu')` (background) or `updateTag('menu')` (same-request).
//
// Resolution order for the base URL:
//   1. INTERNAL_API_BASE_URL — server-only, points at the private backend in prod
//      (e.g. a Fly internal address or VPC hostname). Avoids the public hop.
//   2. NEXT_PUBLIC_API_BASE_URL — fallback / dev / preview.
//   3. http://localhost:8080 — last-resort local dev.
//
// We DO NOT forward auth tokens here: every endpoint below is public (the carta
// is public on the marketing surface). Auth-gated reads still go through
// `apiClient` on the client side via @tanstack/react-query.

function resolveBaseUrl(): string {
  // Server-side fetch needs an absolute URL. NEXT_PUBLIC_API_BASE_URL is often
  // a relative path (e.g. "/api") because the browser relies on the Next dev
  // rewrite to forward it to the Go backend — that rewrite doesn't apply when
  // Node fetches directly. Treat any non-absolute value as "talk to the
  // backend the rewrite would have hit."
  const explicit =
    process.env.INTERNAL_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (explicit && /^https?:\/\//i.test(explicit)) return explicit;
  return process.env.DERIVA_BACKEND_PROXY_URL ?? "http://localhost:8080";
}

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${resolveBaseUrl()}${path}`, init);
  if (!res.ok) {
    throw new Error(`GET ${path} failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

// Cached fetches happen at request time AND at build time during prerender. At
// build time the backend usually isn't reachable (ECONNREFUSED), so we wrap the
// throw and return null. Callers handle null with a placeholder shell. The
// cached null entry is short-lived (`minutes`) so the next real hit refreshes.
async function tryGetJson<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    return await getJson<T>(path, init);
  } catch {
    return null;
  }
}

// ----- Public canonical /menu -----------------------------------------------
// Returns the flat MenuItem[] from the canonical OpenAPI contract. `locale` is
// an explicit arg (part of the cache key) — the caller resolves it from the
// active locale in a dynamic scope so this cached function never reads cookies.
export async function getMenuItems(
  locale: BackendLocale = DEFAULT_BACKEND_LOCALE
): Promise<components["schemas"]["MenuItem"][] | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("menu");
  return tryGetJson<components["schemas"]["MenuItem"][]>(
    `/menu?locale=${locale}`
  );
}

// ----- UI-shaped MenuView (derived) -----------------------------------------
// /carta wants a sectioned MenuView; the canonical contract only exposes the
// flat /menu MenuItem[]. Group by `section` here so we don't depend on a
// MSW-only /menu/view path. `today_origin` points at the house blend (the
// all-purpose default origin per /12_menu/coffee_origins/README.md). The
// specialty rotation and decaf live on their own origin cards reachable from
// the item detail spec sheet.
export async function getMenuView(
  locale: BackendLocale = DEFAULT_BACKEND_LOCALE
): Promise<MenuView | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("menu");
  const items = await tryGetJson<components["schemas"]["MenuItem"][]>(
    `/menu?locale=${locale}`
  );
  if (!items) return null;
  return {
    categories: groupMenuItems(items),
    today_origin: { id: "orig_house_blend_dach", label: "House Blend · DACH" }
  };
}

// ----- Per-item view --------------------------------------------------------
// Used by /carta/[id] for the rich spec sheet. `locale` is part of the cache
// key so each language caches independently; resolve it in the dynamic caller
// (inside a Suspense boundary) so this cached function never reads cookies.
export async function getMenuItem(
  id: string,
  locale: BackendLocale = DEFAULT_BACKEND_LOCALE
): Promise<ItemDetail | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("menu", `menu-item-${id}`);
  return tryGetJson<ItemDetail>(`/menu/items/${id}?locale=${locale}`);
}

// ----- Per-origin view ------------------------------------------------------
// Used by /carta/origen/[id].
export async function getOriginCard(id: string): Promise<OriginCardView | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("menu", `menu-origin-${id}`);
  return tryGetJson<OriginCardView>(`/menu/origins/${id}`);
}

// ----- Landing /menu — backend-owned PublicMenuView -------------------------
// Powers derivastudio.cl/menu. The backend resolves schedule (weekday vs
// weekend), closed_today, sections, subgroups, addons, executive_menu, and
// item availability — frontend renders verbatim. See ~/.claude/skills/
// deriva-webapp § "Menu rendering contract".
//
// `schedule` is optional: omit to let the backend resolve the current
// Santiago schedule; pass "weekday" or "weekend" only for preview/testing.
export type PublicMenuView = components["schemas"]["PublicMenuView"];
export type PublicMenuSection = components["schemas"]["PublicMenuSection"];
export type PublicMenuSubgroup = components["schemas"]["PublicMenuSubgroup"];
export type PublicMenuItem = components["schemas"]["PublicMenuItem"];
export type PublicMenuAddon = components["schemas"]["PublicMenuAddon"];
export type PublicMenuOffer = components["schemas"]["PublicMenuOffer"];
export type PublicMenuOfferDetailItem = components["schemas"]["PublicMenuOfferDetailItem"];
export type PublicMenuOfferItemPricing = components["schemas"]["PublicMenuOfferItemPricing"];
export type ExecutiveMenu = components["schemas"]["ExecutiveMenu"];
export type PublicFeaturedPick = components["schemas"]["PublicFeaturedPick"];
export type PublicMenuSchedule = components["schemas"]["PublicMenuSchedule"];

type PublicMenuOpts = {
  schedule?: PublicMenuSchedule;
  locale?: "es-CL" | "en" | "pt-BR";
};

async function fetchPublicMenuView(opts: PublicMenuOpts | undefined, init?: RequestInit): Promise<PublicMenuView | null> {
  const params = new URLSearchParams();
  params.set("locale", opts?.locale ?? "es-CL");
  if (opts?.schedule) params.set("schedule", opts.schedule);
  const view = await tryGetJson<PublicMenuView>(`/public/menu?${params.toString()}`, init);
  // The backend's `season` is a hand-set string that goes stale; the label is
  // derived from the calendar instead.
  return view ? { ...view, season: getSeasonLabel(new Date(), opts?.locale ?? "es-CL") } : null;
}

// Cached copy for the signage and landing surfaces, which only need the
// structure and dishes. Curated picks are not shown on those surfaces.
export async function getPublicMenuView(opts?: PublicMenuOpts): Promise<PublicMenuView | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("menu", "public-menu");
  return fetchPublicMenuView(opts);
}

// The backend answers in ~0.2 s; past this a visitor is better served by the
// saved carta than by a page that never finishes loading.
const MENU_TIMEOUT_MS = 5_000;

// no-store even under "use cache": Next otherwise keeps the response itself for
// 15 minutes (and across builds), so a "fresh" shell could hold an old menu.
async function fetchUsablePublicMenu(opts?: PublicMenuOpts): Promise<PublicMenuView | null> {
  const view = await fetchPublicMenuView(opts, { cache: "no-store", signal: AbortSignal.timeout(MENU_TIMEOUT_MS) });
  return isPublicMenuView(view) ? view : null;
}

// Uncached read for /menu. Since 2026-11-02 the payload carries curated picks
// (`featured`, `highlight`, `pairs_with`) that start and stop by date and daily
// window, plus stock-driven availability, so the backend serves it no-store
// and asks clients not to cache it. Callers must sit inside a Suspense
// boundary (Cache Components): this is request-time data.
export async function getLivePublicMenuView(opts?: PublicMenuOpts): Promise<PublicMenuView | null> {
  return fetchUsablePublicMenu(opts);
}

// The Spanish carta painted in /menu's prerendered shell, always followed by
// the live read above. Three deliberate choices:
//   - It throws on failure: a failed background refresh keeps the last good shell.
//   - It never expires, so no visitor waits on the backend for the shell (and a
//     backend outage can't turn an expired shell into an error page).
//   - It is NOT tagged "menu": stock edits expire that tag outright, which would
//     do both of the above to the next visitor. The live read carries the edit.
// A build without the backend gets null: the page then prerenders the skeleton,
// and the first visit replaces it in the background.
export async function getCachedPublicMenu(): Promise<CachedPublicMenu | null> {
  "use cache";
  const view = await fetchUsablePublicMenu();
  const menu = view && hasDishes(view) ? view : null;
  cacheLife({ stale: 60, revalidate: menu ? 60 : 1, expire: 60 * 60 * 24 * 365 });
  if (menu) return { menu, fetchedAt: Date.now() };
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("Public menu unavailable; keeping the last good carta");
  }
  return null;
}

// Operational displays need today's published edition even when the customer
// menu intentionally hides Menu Ejecutivo outside the lunch window.
export async function getPublicExecutiveMenu(
  locale: "es-CL" | "en" | "pt-BR" = "es-CL"
): Promise<ExecutiveMenu | null> {
  return tryGetJson<ExecutiveMenu>(`/public/menu-ejecutivo?locale=${locale}`, {
    cache: "no-store"
  });
}
