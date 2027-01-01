/** What the progress bar shows: the way from zero to the next reward. */
export function pointsProgress(points: number, costs: readonly number[]) {
  const next = [...costs].filter((cost) => cost > points).sort((a, b) => a - b)[0] ?? null;
  return {
    next,
    missing: next === null ? 0 : next - points,
    filled: next === null ? 1 : Math.max(0, Math.min(1, points / next)),
    /** Rewards already reached, as positions along the bar. */
    marks:
      next === null
        ? []
        : [...new Set(costs)].filter((cost) => cost > 0 && cost <= points).sort((a, b) => a - b).map((cost) => cost / next)
  };
}

/** Closer than this the figures under two stops would touch on a 320 px phone. */
const LABEL_GAP = 0.13;

/** The whole line: every reward at its true distance from zero. */
export function rewardStops(points: number, costs: readonly number[]) {
  const sorted = [...new Set(costs)].filter((cost) => cost > 0).sort((a, b) => a - b);
  const max = sorted.at(-1) ?? 0;
  let previous = 0;
  const stops = sorted.map((cost) => ({ cost, at: cost / max, reached: points >= cost, labelled: false }));
  // The last stop always keeps its figure; one too close to it goes without.
  for (const stop of stops) {
    const last = stop.cost === max;
    if (last || (stop.at - previous >= (previous === 0 ? 0.05 : LABEL_GAP) && 1 - stop.at >= LABEL_GAP)) {
      stop.labelled = true;
      previous = stop.at;
    }
  }
  return { filled: max === 0 ? 0 : Math.max(0, Math.min(1, points / max)), stops };
}

export function formatPoints(points: number): string {
  return points.toLocaleString("es-CL");
}

/** Signed for the activity list: "+118", "−150". */
export function signedPoints(points: number): string {
  return `${points < 0 ? "−" : "+"}${formatPoints(Math.abs(points))}`;
}
