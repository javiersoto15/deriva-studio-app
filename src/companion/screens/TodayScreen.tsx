"use client";

import { Greeting } from "../../../app/(companion)/hoy/_components/Greeting";
import { HoyEdition } from "../../../app/(companion)/hoy/_components/HoyEdition";
import { PointsStrip } from "../../../app/(companion)/hoy/_components/PointsStrip";
import { Paper, Room } from "../ui/Planes";

/** Hoy. `today` is the Santiago calendar day (YYYY-MM-DD) that picks the daily coffee and offer. */
export function TodayScreen({ today }: { today: string }) {
  return (
    <div className="c-ground">
      <main id="panel-hoy" role="tabpanel" aria-labelledby="tab-hoy" className="c-screen c-screen--tabs">
        <Room photo="bar" wide className="c-room--today"><Greeting /></Room>
        <Paper wide>
          <div className="c-today">
            <PointsStrip />
            <div className="c-today__menu"><HoyEdition today={today} /></div>
          </div>
        </Paper>
      </main>
    </div>
  );
}
