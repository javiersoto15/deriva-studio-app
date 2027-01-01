"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMyRewards, usePointsBalance } from "../../../../src/api/hooks";
import { formatPoints } from "../../../../src/companion/points";
import { useActiveBackendLocale } from "../../../../src/i18n/use-active-locale";

/** Balance at a glance and the one action that adds to it. */
export function PointsStrip() {
  const t = useTranslations("points");
  const { data: balance } = usePointsBalance();
  const { data: rewards } = useMyRewards(useActiveBackendLocale());
  const available = rewards?.rewards.filter((reward) => reward.available).length;
  return (
    <section className="c-balance" aria-label={t("title")}>
      <Link href="/cartera">
        <strong>
          {balance
            ? `${formatPoints(balance.available_points)} ${t("unit", { count: balance.available_points })}`
            : t("title")}
        </strong>
        <span className="c-soft c-small">{available === undefined ? t("see") : t("available", { count: available })}</span>
      </Link>
      <Link href="/sumar-visita" className="c-btn c-btn--small">{t("add_visit")}</Link>
    </section>
  );
}
