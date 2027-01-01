import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { formatPoints, pointsProgress, rewardStops } from "../points";
import { Count } from "./Count";

export type RewardView = { id: string; name: string; cost: number; available: boolean };

/** Balance, every reward as a stop, and the distance to the next. Stands on a Room. */
export function PointsBalance({ points, costs, from }: { points: number; costs: readonly number[]; from?: number }) {
  const t = useTranslations("points");
  const [first] = useState(from ?? points);
  const { next, missing } = pointsProgress(points, costs);
  const distance = next === null ? t("all_reached") : t("distance", { points: missing, shown: formatPoints(missing) });
  const { filled, stops } = rewardStops(points, costs);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h1>
        <span className="c-kicker" style={{ display: "block", paddingBottom: 8 }}>{t("title")}</span>
        <b className="c-balance"><Count value={points} from={from} /></b>
      </h1>
      {costs.length > 0 && (
        <>
          <div className="c-stops" aria-hidden="true">
            <ProgressBar filled={filled} />
            {stops.map((stop) => (
              <span key={stop.cost} className="c-stops__stop" data-reached={stop.reached} style={{ left: `${stop.at * 100}%` }}>
                {stop.labelled && <span className="c-num">{formatPoints(stop.cost)}</span>}
              </span>
            ))}
          </div>
          {/* While the figure counts, this sentence would describe a different number. */}
          <p key={points} className={`c-soft${points === first ? "" : " c-after-count"}`} style={{ fontSize: 15, lineHeight: "21px" }}>{distance}</p>
        </>
      )}
    </div>
  );
}

export function ProgressBar({ filled }: { filled: number }) {
  return (
    <span className="c-progress" aria-hidden="true">
      <span className="c-progress__fill" style={{ transform: `scaleX(${filled})` }} />
    </span>
  );
}

/** Within reach it is an object to pick up; until then it stays pressed into the paper. */
export function RewardRow({ reward, points }: { reward: RewardView; points: number }) {
  const t = useTranslations("points");
  const missing = Math.max(0, reward.cost - points);
  return (
    <li className={`c-reward ${reward.available ? "c-reward--open" : "c-reward--locked"}`}>
      <div>
        <span className="c-num c-reward__cost">
          {reward.available && <span className="c-dot" data-on="true" aria-hidden="true" />}
          {formatPoints(reward.cost)} {t("unit", { count: reward.cost })}
        </span>
        <span className="c-reward__name">{reward.name}</span>
        {!reward.available && missing > 0 && <span className="c-small">{t("missing", { points: missing, shown: formatPoints(missing) })}</span>}
      </div>
      {reward.available && (
        <Link
          href={`/canjear/${reward.id}`}
          className="c-btn c-btn--small"
          aria-label={t("redeem_named", { name: reward.name })}
          data-target={`redeem-${reward.id}`}
        >
          {t("redeem")}
        </Link>
      )}
    </li>
  );
}
