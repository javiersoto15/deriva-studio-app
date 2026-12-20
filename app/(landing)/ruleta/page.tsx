import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { STRIP_TOKEN_SCRIPT } from "../../../src/lib/tgc-ruleta";
import { LogoLockup } from "../../../src/ui/LogoLockup";
import { Ruleta } from "./Ruleta";
import "./ruleta.css";

// /ruleta — Trading Fest prize roulette (Sun 20 Dec 2026; Sat closed). Separate from
// /promo?evento=tgc. Email-verified: the Go backend mails a link with the
// token in the fragment; the page moves it to sessionStorage before anything
// else runs, then the visitor explicitly spins. The server picks the result.
//
// References (Paper page "Ruleta · TGC"). v1: Gotcha free-crate dialog,
// Turf prizes list, Gotcha reward card + Duolingo gems, Blackbird voucher.
// v2 wheel (Mobbin + Refero): Fanatics Live collectible wheel (peg ring on
// the rim, logo hub, pin pointer at 12), SHEIN and Temu (crafted rim, bolted
// pointer mount, spin button in the hub), Yami (artwork inside each sector),
// Gotcha crate reveal (ray burst behind one raised reward), WishWish and
// Carbon (the object shown whole and inviting before any action). Built as
// flat printed planes, no gradients, bulbs or casino trim.
// v5 live odds (150-spin cap): Rainbow outcome rows with right-aligned %,
// Cleo prize-draw counts, TikTok Shop thin value bar, On out-of-stock
// state that keeps the page useful (result recovery stays open).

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
          <p>Dom 20 dic · 11:00–20:00</p>
        </footer>
      </div>
    </main>
  );
}
