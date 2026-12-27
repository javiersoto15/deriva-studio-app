import { revalidateTag } from "next/cache";

/**
 * Call after a stock save. Signage and member pages read the new stock on their
 * next request. The home page serves its current strip once more and rebuilds in
 * the background. Keep "max" there: a profile with a short `expire` would also
 * expire the page that was rebuilt after the save.
 */
export function revalidateMenuAfterStockSave(): void {
  revalidateTag("menu", { expire: 0 });
  revalidateTag("landing-menu", "max");
}
