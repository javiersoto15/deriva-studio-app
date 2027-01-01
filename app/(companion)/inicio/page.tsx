import type { Metadata } from "next";

import { Paper, Room } from "../../../src/companion/ui/Planes";
import { FestiveStackedLogo } from "../../../src/ui/FestiveStackedLogo";
import { WelcomeActions } from "./_components/WelcomeActions";

export const metadata: Metadata = {
  title: "Bienvenida"
};

export default function WelcomePage() {
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--beside">
        <Room photo="welcome" />
        <Paper>
          <div className="c-logo"><FestiveStackedLogo height={96} /></div>
          <h1 className="c-h1 c-h1--welcome" style={{ paddingTop: 20 }}>Un coffee, a la Deriva.</h1>
          <WelcomeActions />
        </Paper>
      </main>
    </div>
  );
}
