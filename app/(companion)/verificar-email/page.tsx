"use client";

import { FestiveStackedLogo } from "../../../src/ui/FestiveStackedLogo";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useAuth } from "../../../src/auth/provider";
import { Paper, Room } from "../../../src/companion/ui/Planes";
import { ConfirmedGlyph } from "../../../src/companion/ui/Glyphs";
import { emailLinkMode, emailLinkProblem, type EmailLinkProblem } from "../../../src/lib/email-link";
import { consumeEmailVerificationReturn } from "../../../src/lib/emailVerificationReturn";

// Firebase action-code landing. The links in our emails arrive here with `mode`
// and `oobCode`:
//
//   * mode=signIn       → email-link sign-in, through completeEmailLink.
//   * mode=verifyEmail  → verification only, through applyActionCode. The
//                          backend picks it up on the next /me/identity.
//
// Success shows only after Firebase accepts the code. Every failure says what
// is known and what to do next (see emailLinkProblem).

type Stage = "checking" | "success" | EmailLinkProblem;

function VerifyEmailInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { completeEmailLink, applyActionCode } = useAuth();
  const [stage, setStage] = useState<Stage>("checking");
  const [attempt, setAttempt] = useState(0);
  const [returnPath, setReturnPath] = useState<string>("/carta");

  // Drain the localStorage hint exactly once, on mount. Setting it in state
  // means the Continue button reflects the caller's context (signup → /carta,
  // settings sheet → /estudio) even after the success surface re-renders.
  useEffect(() => {
    const hint = consumeEmailVerificationReturn();
    if (hint) setReturnPath(hint);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const mode = emailLinkMode(params);
    if (!mode) {
      setStage("expired");
      return;
    }

    async function run() {
      const result = mode === "signIn"
        ? await completeEmailLink(process.env.NEXT_PUBLIC_COMPANION_BUNDLED === "true"
          ? "https://app.derivastudio.cl/verificar-email?" + params.toString()
          : window.location.href)
        : await applyActionCode(params.get("oobCode")!);
      if (!cancelled) setStage(result.ok ? "success" : emailLinkProblem(result.code));
    }
    setStage("checking");
    void run();
    return () => {
      cancelled = true;
    };
  }, [params, completeEmailLink, applyActionCode, attempt]);

  return <Surface stage={stage} onContinue={() => router.push(returnPath)} onRetry={() => setAttempt((n) => n + 1)} />;
}

export default function VerificarEmailPage() {
  return (
    <Suspense
      fallback={<Surface stage="checking" onContinue={() => undefined} onRetry={() => undefined} />}
    >
      <VerifyEmailInner />
    </Suspense>
  );
}

function Surface({ stage, onContinue, onRetry }: { stage: Stage; onContinue: () => void; onRetry: () => void }) {
  const t = useTranslations("verifyEmail");
  const common = useTranslations("common");
  return (
    <div className="c-ground">
      <main className="c-screen">
        <Room photo={stage === "checking" || stage === "success" ? undefined : "bar"} tone={stage === "success" ? "confirmed" : undefined} nav={<span className="c-logo"><FestiveStackedLogo height={72} onDark /></span>}>
          <div aria-live="polite" key={stage} className="c-state c-swap">
            {stage === "success" ? <ConfirmedGlyph /> : null}
            <h1 className="c-h1">{t(stage)}</h1>
            <p className="c-soft">{t(`${stage}_body`)}</p>
          </div>
        </Room>
        {stage === "checking" ? null : (
        <Paper>
        <div className="c-actions" style={{ paddingTop: 0 }}>
          {stage === "other_device" ? (
            <>
              <Link href="/ingresar" className="c-btn">{t("sign_in")}</Link>
              <Link href="/inicio" className="c-btn c-btn--outline">{t("to_start")}</Link>
            </>
          ) : stage === "offline" || stage === "failed" ? (
            <>
              <button type="button" className="c-btn" onClick={onRetry}>{t("retry")}</button>
              <Link href="/estudio" className="c-btn c-btn--outline">{t("to_account")}</Link>
            </>
          ) : stage === "expired" ? (
            <>
              <Link href="/estudio" className="c-btn">{t("to_account")}</Link>
              <Link href="/inicio" className="c-btn c-btn--outline">{t("to_start")}</Link>
            </>
          ) : (
            <button type="button" className="c-btn" onClick={onContinue}>{common("continue")}</button>
          )}
        </div>
        </Paper>
        )}
      </main>
    </div>
  );
}
