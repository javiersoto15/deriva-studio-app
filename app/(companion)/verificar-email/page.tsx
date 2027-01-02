"use client";

import { FestiveStackedLogo } from "../../../src/ui/FestiveStackedLogo";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useAuth } from "../../../src/auth/provider";
import { Paper, Room } from "../../../src/companion/ui/Planes";
import { ConfirmedGlyph } from "../../../src/companion/ui/Glyphs";
import { consumeEmailVerificationReturn } from "../../../src/lib/emailVerificationReturn";

// Firebase action-code landing.
//
// The user clicks a verification or sign-in-link in their inbox; Firebase
// routes them here with `mode` + `oobCode` URL params. Three Firebase modes
// can land:
//
//   * mode=signIn       → Firebase email-link sign-in. Use signInWithEmailLink
//                          via AuthProvider.completeEmailLink.
//   * mode=verifyEmail  → Firebase pure verify-email. Use applyActionCode.
//                          The backend's email_verified_at reconciler picks
//                          it up on next /me/identity.
//   * unrecognized      → expired/already-consumed link.
//
// Three terminal surfaces:
//   - success
//   - expired (link no longer valid; offer "Mándame otro enlace")
//   - already-verified

type Stage =
  | { kind: "checking" }
  | { kind: "success"; mode: "signIn" | "verifyEmail" }
  | { kind: "expired" }
  | { kind: "already_verified" };

function VerifyEmailInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { completeEmailLink, applyActionCode } = useAuth();
  const [stage, setStage] = useState<Stage>({ kind: "checking" });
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
    const mode = params.get("mode");
    const oobCode = params.get("oobCode");
    if (!oobCode) {
      setStage({ kind: "expired" });
      return;
    }

    async function run() {
      if (mode === "signIn") {
        const result = await completeEmailLink(process.env.NEXT_PUBLIC_COMPANION_BUNDLED === "true"
          ? "https://app.derivastudio.cl/verificar-email?" + params.toString()
          : window.location.href);
        if (cancelled) return;
        if (result.ok) {
          setStage({ kind: "success", mode: "signIn" });
        } else if (result.code === "auth/invalid-action-code" || result.code === "auth/invalid-email-link") {
          setStage({ kind: "expired" });
        } else {
          // Already-signed-in users that hit a stale link get auth/...; surface
          // as already-verified since the practical outcome is "we already
          // know who you are."
          setStage({ kind: "already_verified" });
        }
        return;
      }
      // Default: treat as verifyEmail (or revoke). applyActionCode handles
      // both; failure indicates expired or already-consumed.
      const result = await applyActionCode(oobCode!);
      if (cancelled) return;
      if (result.ok) {
        setStage({ kind: "success", mode: "verifyEmail" });
      } else if (result.code === "auth/invalid-action-code" || result.code === "auth/expired-action-code") {
        setStage({ kind: "expired" });
      } else {
        setStage({ kind: "already_verified" });
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [params, completeEmailLink, applyActionCode]);

  return <Surface stage={stage} onContinue={() => router.push(returnPath)} />;
}

export default function VerificarEmailPage() {
  return (
    <Suspense
      fallback={<Surface stage={{ kind: "checking" }} onContinue={() => undefined} />}
    >
      <VerifyEmailInner />
    </Suspense>
  );
}

const COPY: Record<Stage["kind"], { title: string; body: string }> = {
  checking: { title: "Confirmando tu email…", body: "Estamos revisando tu enlace." },
  success: { title: "Tu email está confirmado.", body: "Ya quedó enlazado a tu cuenta." },
  expired: {
    title: "Este enlace ya no sirve.",
    body: "Venció o ya se había usado. Puedes pedir otro desde Cuenta."
  },
  already_verified: {
    title: "Tu email ya estaba confirmado.",
    body: "Está conectado a tu cuenta. No tienes que hacer nada más."
  }
};

function Surface({ stage, onContinue }: { stage: Stage; onContinue: () => void }) {
  const { title, body } = COPY[stage.kind];
  return (
    <div className="c-ground">
      <main className="c-screen">
        <Room photo={stage.kind === "expired" ? "bar" : undefined} tone={stage.kind === "success" ? "confirmed" : undefined} nav={<span className="c-logo"><FestiveStackedLogo height={72} onDark /></span>}>
          <div aria-live="polite" key={stage.kind} className="c-state c-swap">
            {stage.kind === "success" ? <ConfirmedGlyph /> : null}
            <h1 className="c-h1">{title}</h1>
            <p className="c-soft">{body}</p>
          </div>
        </Room>
        {stage.kind === "checking" ? null : (
        <Paper>
        <div className="c-actions" style={{ paddingTop: 0 }}>
          {stage.kind === "expired" ? (
            <>
              <Link href="/estudio" className="c-btn">Ir a Cuenta</Link>
              <Link href="/inicio" className="c-btn c-btn--outline">Volver al inicio</Link>
            </>
          ) : (
            <button type="button" className="c-btn" onClick={onContinue}>Continuar</button>
          )}
        </div>
        </Paper>
        )}
      </main>
    </div>
  );
}
