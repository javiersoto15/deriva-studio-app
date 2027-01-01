import Link from "next/link";
import { useTranslations } from "next-intl";
import { formatPoints, pointsProgress } from "../points";
import { Count } from "./Count";

export type RewardView = { id: string; name: string; cost: number; available: boolean };

/** Balance, bar and distance. Also drawn inside the walkthroughs. */
export function PointsBalance({ points, costs, from }: { points: number; costs: readonly number[]; from?: number }) {
  const t = useTranslations("points");
  const progress = pointsProgress(points, costs);
  const distance =
    progress.next === null ? t("all_reached") : t("distance", { points: progress.missing, shown: formatPoints(progress.missing) });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <h1 className="c-points">
        <b><Count value={points} from={from} /></b>
        <span>{t("unit", { count: points })}</span>
      </h1>
      <ProgressBar filled={progress.filled} marks={progress.marks} />
      {costs.length > 0 && <p className="c-soft" style={{ fontSize: 15, lineHeight: "21px" }}>{distance}</p>}
    </div>
  );
}

export function ProgressBar({ filled, marks }: { filled: number; marks: readonly number[] }) {
  return (
    <div className="c-progress" aria-hidden="true">
      <span className="c-progress__fill" style={{ transform: `scaleX(${filled})` }} />
      {marks.map((mark) => (
        <span key={mark} className="c-progress__mark" style={{ left: `calc(${mark * 100}% - 1px)` }} />
      ))}
    </div>
  );
}

export function RewardRow({ reward, points }: { reward: RewardView; points: number }) {
  const t = useTranslations("points");
  const missing = Math.max(0, reward.cost - points);
  return (
    <li className={`c-reward${reward.available ? "" : " c-reward--locked"}`}>
      <span className="c-num c-reward__cost">{formatPoints(reward.cost)}</span>
      <span className="c-reward__name">
        {reward.name}
        {!reward.available && missing > 0 && <small>{t("missing", { points: missing, shown: formatPoints(missing) })}</small>}
      </span>
      {reward.available && (
        <Link
          href={`/canjear/${reward.id}`}
          className="c-btn c-btn--outline c-btn--small"
          style={{ borderColor: "var(--c-ink)" }}
          aria-label={t("redeem_named", { name: reward.name })}
          data-target={`redeem-${reward.id}`}
        >
          {t("redeem")}
        </Link>
      )}
    </li>
  );
}
