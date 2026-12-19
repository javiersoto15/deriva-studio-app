import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { STRIP_TOKEN_SCRIPT } from "../../../src/lib/tgc-ruleta";
import { LogoLockup } from "../../../src/ui/LogoLockup";
import { Ruleta } from "./Ruleta";
import "./ruleta.css";

// /ruleta — Trading Fest prize roulette (19–20 Dec 2026). Separate from
// /promo?evento=tgc. Email-verified: the Go backend mails a link with the
// token in the fragment; the page moves it to sessionStorage before anything
// else runs, then the visitor explicitly spins. The server picks the result.
//
// References (Paper page "Ruleta · TGC"): Gotcha free-crate dialog (say
// what's inside, one explicit action before anything happens), Turf prizes
// list (prize name left, detail right, one row each), Gotcha reward card +
// Duolingo gems (one centred result, nothing else competing), Blackbird and
// the TGC voucher (mono expiry beside the code). Flat, no casino lights.

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "800"],
  variable: "--font-bricolage",
  display: "swap"
});

export const metadata: Metadata = {
  title: "Ruleta Trading Fest · Deriva",
  description:
    "Gira la ruleta de Deriva en Trading Fest por un pull legendario o un pull raro.",
  robots: { index: false, follow: false },
  // The token never reaches a URL we send, but keep referrers off anyway.
  referrer: "no-referrer"
};

export default function RuletaPage() {
  return (
    <main className={`rl ${bricolage.variable}`}>
      {/* Runs during HTML parse — before hydration and before analytics. */}
      <script dangerouslySetInnerHTML={{ __html: STRIP_TOKEN_SCRIPT }} />
      <div className="rl-col">
        <header className="rl-mast">
          <LogoLockup
            isotipo={36}
            wordmarkSize={22}
            wordmarkLine={22}
            subSize={7}
            gap={10}
            isotipoColor="#F4EDE6"
            wordmarkColor="#F4EDE6"
          />
          <p className="rl-mast__place">
            Trading Fest
            <br />
            Estación Mapocho
          </p>
        </header>

        <Ruleta />

        <footer className="rl-foot">
          <p>Deriva On Wheels · Estación Mapocho</p>
          <p>Sáb 19 y dom 20 dic · 11:00–20:00</p>
        </footer>
      </div>
    </main>
  );
}
