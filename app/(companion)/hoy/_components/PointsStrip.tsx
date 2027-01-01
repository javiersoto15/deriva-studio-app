"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMyRewards, usePointsBalance } from "../../../../src/api/hooks";
import { formatPoints, pointsProgress } from "../../../../src/companion/points";
import { ProgressBar } from "../../../../src/companion/ui/Points";
import { useActiveBackendLocale } from "../../../../src/i18n/use-active-locale";

/** The member's pass: balance, the way to the next reward, and the action that adds to it. */
export function PointsStrip() {
  const t = useTranslations("points");
  const { data: balance } = usePointsBalance();
  const { data: rewards } = useMyRewards(useActiveBackendLocale());
  const available = rewards?.rewards.filter((reward) => reward.available).length;
  const points = balance?.available_points;
  return (
    <section className="c-pass" aria-label={t("title")}>
      <Link href="/cartera" className="c-pass__figure">
        {points === undefined ? (
          <strong><span>{t("title")}</span></strong>
        ) : (
          <>
            <strong><b>{formatPoints(points)}</b><span>{t("unit", { count: points })}</span></strong>
            <ProgressBar filled={rewards ? pointsProgress(points, rewards.rewards.map((reward) => reward.points_cost)).filled : 0} />
          </>
        )}
        <span className="c-soft c-small">{available === undefined ? t("see") : t("available", { count: available })}</span>
      </Link>
      <Link href="/sumar-visita" className="c-btn">{t("add_visit")}</Link>
    </section>
  );
}
