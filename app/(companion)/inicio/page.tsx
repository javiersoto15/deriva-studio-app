import type { Metadata } from "next";

import { FestiveStackedLogo } from "../../../src/ui/FestiveStackedLogo";
import { WelcomeActions } from "./_components/WelcomeActions";

export const metadata: Metadata = {
  title: "Bienvenida"
};

export default function WelcomePage() {
  return (
    <div className="c-ground c-ground--tint">
      <main className="c-screen">
        <FestiveStackedLogo height={84} />
        <h1 className="c-h1 c-h1--welcome">Un coffee, a la Deriva.</h1>
        <WelcomeActions />
      </main>
    </div>
  );
}
