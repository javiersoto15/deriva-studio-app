import Link from "next/link";
import type { ReactNode } from "react";
import { BackGlyph } from "./Glyphs";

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
  return (
    <div className="c-ground">
      <main className="c-screen">
        {backHref || step ? (
          <div className="c-head" style={{ minHeight: 44 }}>
            {backHref ? <Link href={backHref} className="c-back"><BackGlyph />Atrás</Link> : <span />}
            {step ? <span className="c-soft c-small">{step}</span> : null}
          </div>
        ) : null}
        <h1 className="c-h1" style={{ paddingTop: 20 }}>{title}</h1>
        {intro ? <p className="c-soft" style={{ paddingTop: 8 }}>{intro}</p> : null}
        {children}
      </main>
    </div>
  );
}

export function FormError({ id, children }: { id?: string; children: ReactNode }) {
  return <p id={id} role="alert" className="c-error">{children}</p>;
}
