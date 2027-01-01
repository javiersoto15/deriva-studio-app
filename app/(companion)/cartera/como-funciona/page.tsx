"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { EarnWalkthrough, ProgressWalkthrough, RedeemWalkthrough } from "../../../../src/companion/stageshow/walkthroughs";
import { BackGlyph } from "../../../../src/companion/ui/Glyphs";

// Cómo funciona: earning, progress and redeeming, each shown and written out.
export default function ComoFuncionaPage() {
  const t = useTranslations("howItWorks");
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs c-screen--wide">
        <Link href="/cartera" className="c-back"><BackGlyph />{t("back")}</Link>
        <h1 className="c-h1" style={{ paddingTop: 8 }}>{t("title")}</h1>
        <p className="c-soft" style={{ paddingTop: 8 }}>{t("intro")}</p>
        <div className="c-walks">
          <EarnWalkthrough />
          <ProgressWalkthrough />
          <RedeemWalkthrough />
        </div>
        <p className="c-soft c-small" style={{ paddingTop: 28 }}>{t("example_note")}</p>
      </main>
    </div>
  );
}
