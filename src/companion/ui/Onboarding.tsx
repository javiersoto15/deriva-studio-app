import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BackGlyph } from "./Glyphs";
import { Paper, Room } from "./Planes";

/** Frame shared by sign-in and onboarding steps: back, where you are, title, one sentence. */
export function OnboardingScreen({
  backHref,
  step,
  title,
  intro,
  children
}: {
  backHref?: string;
  step?: ReactNode;
  title: ReactNode;
  intro?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("common");
  return (
    <div className="c-ground">
      <main className="c-screen">
        <Room
          photo="bar"
          nav={
            <>
              {backHref ? <Link href={backHref} className="c-back"><BackGlyph />{t("back")}</Link> : <span />}
              {step ? <span className="c-kicker">{step}</span> : null}
            </>
          }
        >
          <h1 className="c-h1">{title}</h1>
        </Room>
        <Paper>
          {intro ? <p className="c-soft" style={{ paddingBottom: 20 }}>{intro}</p> : null}
          {children}
        </Paper>
      </main>
    </div>
  );
}

export function FormError({ id, children }: { id?: string; children: ReactNode }) {
  return <p id={id} role="alert" className="c-error">{children}</p>;
}
