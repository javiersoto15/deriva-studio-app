"use client";

import { useLocale, useTranslations } from "next-intl";

import { useCompanionMenu } from "../../../../src/api/hooks";
import { LoadProblem } from "../../../../src/companion/ui/LoadProblem";
import { useActiveBackendLocale } from "../../../../src/i18n/use-active-locale";
import type { Locale } from "../../../../src/i18n/locale";
import { MenuSections } from "./MenuSections";

export function CartaMenu() {
  const t = useTranslations("menu");
  const locale = useLocale() as Locale;
  const menu = useCompanionMenu(useActiveBackendLocale());

  if (!menu.data) {
    if (menu.isError || menu.isPaused) {
      return <LoadProblem paused={menu.isPaused} onRetry={() => void menu.refetch()} />;
    }
    return <MenuSkeleton label={t("loading")} />;
  }

  return (
    <MenuSections
      menu={menu.data}
      locale={locale}
      offerLabels={{
        offer: t("offer"),
        includes: t("offer_includes"),
        rates: t("offer_rates"),
        soldOut: t("offer_sold_out"),
        included: t("offer_included"),
        fixedPrice: t("offer_fixed_price"),
        supplement: t("offer_supplement"),
        controlledSelection: t("offer_controlled_selection")
      }}
    />
  );
}

function MenuSkeleton({ label }: { label: string }) {
  return (
    <div className="c-late" aria-busy="true" style={{ paddingTop: 16 }}>
      <p className="sr-only" role="status">{label}</p>
      <div className="c-chips">
        {[92, 76, 110].map((width) => <span key={width} className="c-skel" style={{ width, height: 44, borderRadius: 99, flex: "none" }} />)}
      </div>
      <div className="c-grid" style={{ paddingTop: 24 }}>
        {[0, 1, 2, 3].map((tile) => <span key={tile} className="c-skel c-grid__photo" />)}
      </div>
    </div>
  );
}
