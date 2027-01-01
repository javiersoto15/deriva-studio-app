"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import { useCompanionMenu } from "../../../../src/api/hooks";
import { useActiveBackendLocale } from "../../../../src/i18n/use-active-locale";
import type { Locale } from "../../../../src/i18n/locale";
import { collectAvailableAuthorCoffees, collectMenuPromotions, dailySelectionIndex } from "../../../../src/companion/menu-discovery";
import { LoadProblem } from "../../../../src/companion/ui/LoadProblem";
import { TodayMenuPanels } from "./TodayMenuPanels";

export function HoyEdition({ today: date }: { today: string }) {
  const backendLocale = useActiveBackendLocale();
  const locale = useLocale() as Locale;
  const menuQuery = useCompanionMenu(backendLocale);
  const today = useTranslations("today");
  const menuCopy = useTranslations("menu");

  const promotions = useMemo(
    () => (menuQuery.data ? collectMenuPromotions(menuQuery.data) : []),
    [menuQuery.data]
  );
  const authorCoffees = useMemo(
    () => (menuQuery.data ? collectAvailableAuthorCoffees(menuQuery.data) : []),
    [menuQuery.data]
  );
  // Each day opens on a different coffee and offer; the rest follow in carta order.
  const promotionIndex = dailySelectionIndex(promotions.length, date, "promotion");
  const authorIndex = dailySelectionIndex(authorCoffees.length, date, "author");

  if (!menuQuery.data) {
    if (menuQuery.isError || menuQuery.isPaused) {
      return <LoadProblem paused={menuQuery.isPaused} onRetry={() => void menuQuery.refetch()} />;
    }
    return (
      <div className="c-section c-late" aria-busy="true">
        <p className="sr-only" role="status">{today("loading")}</p>
        <span className="c-skel" style={{ width: 150, height: 26 }} />
        <span className="c-skel" style={{ width: "84%", maxWidth: 320, aspectRatio: "4 / 5", borderRadius: 20 }} />
      </div>
    );
  }

  return (
    <TodayMenuPanels
      menu={menuQuery.data}
      locale={locale}
      promotionIndex={promotionIndex}
      authorIndex={authorIndex}
      labels={{
        promotions: today("promotions"),
        promotionsEmpty: today("promotions_empty"),
        authorCoffee: today("author_coffee"),
        authorCoffeeItem: today("author_coffee_item"),
        authorEmpty: today("author_empty"),
        previousPromotion: today("previous_promotion"),
        nextPromotion: today("next_promotion"),
        previousCoffee: today("previous_coffee"),
        nextCoffee: today("next_coffee"),
        viewMenu: today("view_menu"),
        authorBy: today("author_by")
      }}
      offerLabels={{
        offer: menuCopy("offer"),
        includes: menuCopy("offer_includes"),
        rates: menuCopy("offer_rates"),
        soldOut: menuCopy("offer_sold_out"),
        included: menuCopy("offer_included"),
        fixedPrice: menuCopy("offer_fixed_price"),
        supplement: menuCopy("offer_supplement"),
        controlledSelection: menuCopy("offer_controlled_selection")
      }}
    />
  );
}
