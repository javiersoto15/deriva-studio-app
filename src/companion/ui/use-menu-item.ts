"use client";

import { useMemo } from "react";
import { useCompanionMenu, type PublicMenuItem } from "../../api/hooks";
import { useActiveBackendLocale } from "../../i18n/use-active-locale";

/** Items of the menu payload by id. Photos and descriptions live there, already cached by Carta. */
export function useMenuItems(): { items: ReadonlyMap<string, PublicMenuItem>; loading: boolean } {
  const menu = useCompanionMenu(useActiveBackendLocale());
  const items = useMemo(() => {
    const byId = new Map<string, PublicMenuItem>();
    for (const section of menu.data?.sections ?? []) {
      for (const item of [...(section.items ?? []), ...(section.subgroups ?? []).flatMap((group) => group.items ?? [])]) {
        if (item && !byId.has(item.id)) byId.set(item.id, item);
      }
    }
    return byId;
  }, [menu.data]);
  return { items, loading: menu.isPending && !menu.isPaused };
}
