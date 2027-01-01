"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useMyRewards, usePointsBalance } from "../../../src/api/hooks";
import { LoadProblem } from "../../../src/companion/ui/LoadProblem";
import { Paper, Room } from "../../../src/companion/ui/Planes";
import { PointsOverview } from "../../../src/companion/ui/PointsOverview";
import { useActiveBackendLocale } from "../../../src/i18n/use-active-locale";

const SHOWN_POINTS = ["companion", "shown-points"];

// Puntos: balance, distance to the next reward, and every reward with its cost.
export default function CarteraPage() {
  const t = useTranslations("points");
  const balance = usePointsBalance();
  const rewardsQuery = useMyRewards(useActiveBackendLocale());
  const rewards = [...(rewardsQuery.data?.rewards ?? [])].sort((a, b) => a.points_cost - b.points_cost);
  const points = balance.data?.available_points ?? 0;

  // Coming back after a visit or a redemption, count from the balance last shown.
  // It lives in the query cache, which is cleared when the member signs out.
  const queryClient = useQueryClient();
  const [shownBefore] = useState(() => queryClient.getQueryData<number>(SHOWN_POINTS));
  const shown = balance.data?.available_points;
  useEffect(() => {
    if (shown !== undefined) queryClient.setQueryData(SHOWN_POINTS, shown);
  }, [queryClient, shown]);

  const missing = [balance, rewardsQuery].filter((query) => !query.data);
  const problem = missing.some((query) => query.isError || query.isPaused);
  const retry = () => missing.forEach((query) => void query.refetch());

  return (
    <div className="c-ground">
      <main id="panel-cartera" role="tabpanel" aria-labelledby="tab-cartera" className="c-screen c-screen--tabs">
        {problem ? (
          <>
            <Room wide photo="bar"><h1 className="c-h1">{t("title")}</h1></Room>
            <Paper wide><LoadProblem paused={missing.some((query) => query.isPaused)} onRetry={retry} /></Paper>
          </>
        ) : missing.length > 0 ? (
          <CarteraSkeleton label={t("loading")} />
        ) : (
          <PointsOverview
            points={points}
            from={shownBefore}
            rewards={rewards.map((reward) => ({ id: reward.id, name: reward.name, cost: reward.points_cost, available: reward.available }))}
          />
        )}
      </main>
    </div>
  );
}

function CarteraSkeleton({ label }: { label: string }) {
  return (
    <>
      <Room wide>
        <div className="c-late" aria-busy="true" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <p className="sr-only" role="status">{label}</p>
          <span className="c-skel" style={{ width: 170, height: 60 }} />
          <span className="c-skel" style={{ height: 8, marginBottom: 40 }} />
        </div>
      </Room>
      <Paper wide>
        <div className="c-late c-rewards">
          {[0, 1, 2, 3, 4].map((row) => <span key={row} className="c-skel" style={{ height: 84, borderRadius: 20 }} />)}
        </div>
      </Paper>
    </>
  );
}
