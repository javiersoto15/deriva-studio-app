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

export function formatPoints(points: number): string {
  return points.toLocaleString("es-CL");
}

/** Signed for the activity list: "+118", "−150". */
export function signedPoints(points: number): string {
  return `${points < 0 ? "−" : "+"}${formatPoints(Math.abs(points))}`;
}
