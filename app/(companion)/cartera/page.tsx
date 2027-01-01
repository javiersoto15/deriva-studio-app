"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMyRewards, usePointsBalance } from "../../../src/api/hooks";
import { LoadProblem } from "../../../src/companion/ui/LoadProblem";
import { PointsBalance, RewardRow } from "../../../src/companion/ui/Points";
import { useActiveBackendLocale } from "../../../src/i18n/use-active-locale";

// Puntos: balance, distance to the next reward, and every reward with its cost.
export default function CarteraPage() {
  const t = useTranslations("points");
  const balance = usePointsBalance();
  const rewardsQuery = useMyRewards(useActiveBackendLocale());
  const rewards = [...(rewardsQuery.data?.rewards ?? [])].sort((a, b) => a.points_cost - b.points_cost);
  const points = balance.data?.available_points ?? 0;

  const missing = [balance, rewardsQuery].filter((query) => !query.data);
  const problem = missing.some((query) => query.isError || query.isPaused);
  const retry = () => missing.forEach((query) => void query.refetch());

  return (
    <div className="c-ground">
      <main id="panel-cartera" role="tabpanel" aria-labelledby="tab-cartera" className="c-screen c-screen--tabs c-screen--wide">
        {problem ? (
          <>
            <h1 className="c-h1">{t("title")}</h1>
            <LoadProblem paused={missing.some((query) => query.isPaused)} onRetry={retry} />
          </>
        ) : missing.length > 0 ? (
          <CarteraSkeleton label={t("loading")} />
        ) : (
          <div className="c-split">
            <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <PointsBalance points={points} costs={rewards.map((reward) => reward.points_cost)} />
              <div className="c-pair">
                <Link href="/sumar-visita" className="c-btn">{t("add_visit")}</Link>
                <Link href="/actividad" className="c-btn c-btn--outline">{t("activity")}</Link>
              </div>
              <p className="c-soft c-small">
                {t("rule")}{" "}
                <Link href="/cartera/como-funciona" className="c-inline-link">{t("how")}</Link>
              </p>
            </section>

            <section className="c-section" aria-labelledby="rewards-title">
              <h2 id="rewards-title" className="c-h2">{t("rewards")}</h2>
              {rewards.length === 0 ? (
                <p className="c-soft" style={{ borderTop: "1px solid var(--c-line)", paddingTop: 14 }}>{t("no_rewards")}</p>
              ) : (
                <ul className="c-list">
                  {rewards.map((reward) => (
                    <RewardRow
                      key={reward.id}
                      points={points}
                      reward={{ id: reward.id, name: reward.name, cost: reward.points_cost, available: reward.available }}
                    />
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

function CarteraSkeleton({ label }: { label: string }) {
  return (
    <div className="c-split" aria-busy="true">
      <p className="sr-only" role="status">{label}</p>
      <div className="c-late" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <span className="c-skel" style={{ width: 160, height: 56 }} />
        <span className="c-skel" style={{ height: 8 }} />
        <div className="c-pair">
          <span className="c-skel" style={{ height: 52, borderRadius: 99 }} />
          <span className="c-skel" style={{ height: 52, borderRadius: 99 }} />
        </div>
      </div>
      <div className="c-section c-late">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="c-reward">
            <span className="c-skel" style={{ width: 52, height: 18 }} />
            <span className="c-skel" style={{ flex: 1, height: 18 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
