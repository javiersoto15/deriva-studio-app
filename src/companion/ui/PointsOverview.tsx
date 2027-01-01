import Link from "next/link";
import { useTranslations } from "next-intl";
import { Paper, Room } from "./Planes";
import { PointsBalance, RewardRow, type RewardView } from "./Points";

/** The Puntos screen once loaded. */
export function PointsOverview({ points, from, rewards }: { points: number; from?: number; rewards: readonly RewardView[] }) {
  const t = useTranslations("points");
  return (
    <>
      <Room wide><PointsBalance points={points} from={from} costs={rewards.map((reward) => reward.cost)} /></Room>
      <Paper wide>
        <div className="c-points">
          <section className="c-section">
            <div className="c-pair">
              <Link href="/sumar-visita" className="c-btn">{t("add_visit")}</Link>
              <Link href="/actividad" className="c-btn c-btn--outline">{t("activity")}</Link>
            </div>
            <p className="c-well c-small">
              {t("rule")} <Link href="/cartera/como-funciona" className="c-inline-link">{t("how")}</Link>
            </p>
          </section>

          <section className="c-section" aria-label={t("rewards")}>
            <h2 className="c-h2">{t("rewards")}</h2>
            {rewards.length === 0 ? (
              <p className="c-well c-soft">{t("no_rewards")}</p>
            ) : (
              <ul className="c-rewards">
                {rewards.map((reward) => <RewardRow key={reward.id} points={points} reward={reward} />)}
              </ul>
            )}
          </section>
        </div>
      </Paper>
    </>
  );
}
