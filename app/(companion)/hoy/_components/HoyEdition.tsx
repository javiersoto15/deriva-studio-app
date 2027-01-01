"use client";

import { useEffect, useMemo, useState } from "react";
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
  const [manualPromotionIndex, setManualPromotionIndex] = useState<number | null>(null);
  const [manualAuthorIndex, setManualAuthorIndex] = useState<number | null>(null);

  const promotions = useMemo(
    () => (menuQuery.data ? collectMenuPromotions(menuQuery.data) : []),
    [menuQuery.data]
  );
  const authorCoffees = useMemo(
    () => (menuQuery.data ? collectAvailableAuthorCoffees(menuQuery.data) : []),
    [menuQuery.data]
  );
  const initialPromotionIndex = dailySelectionIndex(promotions.length, date, "promotion");
  const initialAuthorIndex = dailySelectionIndex(authorCoffees.length, date, "author");
  useEffect(() => {
    setManualPromotionIndex(null);
    setManualAuthorIndex(null);
  }, [date, promotions.length, authorCoffees.length]);
  const promotionIndex = resolveIndex(manualPromotionIndex, initialPromotionIndex, promotions.length);
  const authorIndex = resolveIndex(manualAuthorIndex, initialAuthorIndex, authorCoffees.length);

  if (!menuQuery.data) {
    if (menuQuery.isError || menuQuery.isPaused) {
      return <LoadProblem paused={menuQuery.isPaused} onRetry={() => void menuQuery.refetch()} />;
    }
    return (
      <div className="c-section c-late" aria-busy="true">
        <p className="sr-only" role="status">{today("loading")}</p>
        <span className="c-skel" style={{ width: 150, height: 22, marginBottom: 14 }} />
        <span className="c-skel c-photo" />
        <span className="c-skel" style={{ width: "60%", height: 20, marginTop: 14 }} />
      </div>
    );
  }

  return (
    <TodayMenuPanels
      menu={menuQuery.data}
      locale={locale}
      promotionIndex={promotionIndex}
      authorIndex={authorIndex}
      onPromotionIndexChange={setManualPromotionIndex}
      onAuthorIndexChange={setManualAuthorIndex}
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

function resolveIndex(manual: number | null, initial: number | null, count: number): number | null {
  if (count === 0) return null;
  const index = manual ?? initial ?? 0;
  return ((index % count) + count) % count;
}

