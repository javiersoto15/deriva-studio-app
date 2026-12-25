import type { PublicMenuItem, PublicMenuView } from "../../../../../src/api/server";
import { clp } from "../../../../../src/api/offer-variants";
import { pricesPerOrigin } from "../../../../../src/api/origin-pricing";
import { buildDoors, groupOffers, indexItems, resolveFeatured, stopItems } from "./doors";

export function priceText(item: PublicMenuItem): string {
  if (item.price_label) return item.price_label;
  return typeof item.price_clp === "number" ? clp(item.price_clp) : "";
}

type Menu = Pick<PublicMenuView, "sections" | "featured" | "closed_today" | "closed_label">;

/** What the entrance says that the backend can change, by the `data-slot` that
 *  marks it in the HTML. A price has its own slot inside its dish's. */
export function entranceSlots(menu: Menu): Map<string, string> {
  const doors = buildDoors(menu);
  const slots = new Map<string, string>();
  const put = (slot: string, ...shown: unknown[]) => slots.set(slot, (slots.get(slot) ?? "") + JSON.stringify(shown));
  const putDish = (slot: string, item: PublicMenuItem, kind?: string) => {
    put(slot, item.name, item.available !== false, kind);
    if (!pricesPerOrigin(item.origin_options)) put(`price ${slot}`, priceText(item));
  };
  if (menu.closed_today) put("closed", menu.closed_label);
  put("total", doors.reduce((n, d) => n + d.itemCount, 0));
  put("combos", doors.reduce((n, d) => n + groupOffers(d.offers).length, 0));
  for (const { item, kind } of resolveFeatured(menu.featured, indexItems(doors))) putDish(`rail ${item.id}`, item, kind);
  for (const door of doors) {
    put(`door ${door.id}`, door.label, door.description);
    put(`count ${door.id}`, door.itemCount);
    for (const stop of door.stops) for (const item of stopItems(door, stop)) putDish(`${stop.key} ${item.id}`, item);
  }
  return slots;
}

const HEARD_NOT_SEEN = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";

/** CSS for a saved entrance the live menu has overtaken: blanks each slot that
 *  is no longer true, without moving anything, and says so on a closed day. */
export function staleEntranceCss(saved: Menu, live: Menu | null): string {
  const now = live ? entranceSlots(live) : new Map<string, string>();
  const selector = (slot: string) => `[data-slot=${JSON.stringify(slot)}]`;
  const stale = [...entranceSlots(saved)].filter(([slot, shown]) => now.get(slot) !== shown).map(([slot]) => slot);
  // Dishes still on show without their price. Their button says so, since
  // browsers read out nothing from inside a hidden price.
  const unpriced = [...entranceSlots(saved).keys()].filter((slot) => stale.includes(`price ${slot}`) && !stale.includes(slot));
  let css = "";
  if (stale.length) css += `${stale.map(selector).join()}{visibility:hidden}`;
  if (unpriced.length) css += `${unpriced.map((slot) => `${selector(slot)}::after`).join()}{content:"precio por confirmar";${HEARD_NOT_SEEN}}`;
  if (live?.closed_today && !saved.closed_today) css += "[data-closed-pill]{display:inline-flex!important}";
  return css;
}
