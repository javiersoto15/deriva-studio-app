"use client";

import { Greeting } from "../../../app/(companion)/hoy/_components/Greeting";
import { HoyEdition } from "../../../app/(companion)/hoy/_components/HoyEdition";
import { PointsStrip } from "../../../app/(companion)/hoy/_components/PointsStrip";

/** Hoy. `today` is the Santiago calendar day (YYYY-MM-DD) that picks the daily coffee and offer. */
export function TodayScreen({ today }: { today: string }) {
  return (
    <div className="c-ground">
      <main id="panel-hoy" role="tabpanel" aria-labelledby="tab-hoy" className="c-screen c-screen--tabs c-screen--wide">
        <Greeting />
        <PointsStrip />
        <HoyEdition today={today} />
      </main>
    </div>
  );
}
