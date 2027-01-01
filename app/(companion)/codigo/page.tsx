"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMemberQrToken } from "../../../src/api/hooks";
import { useAuth } from "../../../src/auth/provider";
import { CloseGlyph } from "../../../src/companion/ui/Glyphs";
import { LoadProblem } from "../../../src/companion/ui/LoadProblem";
import { MemberCodeCard } from "../../../src/companion/ui/MemberCode";

type Code = { token: string; backup: string; expiresAt: number };

// Tu código: full-screen member QR. The server code lasts a few minutes, so it
// renews on expiry while the screen is visible.
export default function CodigoPage() {
  const t = useTranslations("memberCode");
  const router = useRouter();
  const { status: authStatus } = useAuth();
  const { mutateAsync } = useMemberQrToken();
  const [code, setCode] = useState<Code | null>(null);
  const [problem, setProblem] = useState<"offline" | "failed" | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const minting = useRef(false);

  const mint = useCallback(async () => {
    if (minting.current) return;
    if (!navigator.onLine) {
      setProblem("offline");
      return;
    }
    minting.current = true;
    setProblem(null);
    try {
      const next = await mutateAsync();
      setNow(Date.now());
      setCode({ token: next.token, backup: next.backup_code, expiresAt: Date.parse(next.expires_at) });
    } catch {
      setProblem(navigator.onLine ? "failed" : "offline");
    } finally {
      minting.current = false;
    }
  }, [mutateAsync]);

  // Wait for Firebase to restore the session: a request sent before that goes
  // out without credentials and its 401 signs the member out.
  useEffect(() => {
    if (authStatus === "authenticated") void mint();
  }, [authStatus, mint]);

  useEffect(() => {
    if (!code) return;
    const tick = () => {
      if (document.visibilityState === "hidden") return;
      setNow(Date.now());
      if (Date.now() >= code.expiresAt) {
        setCode(null);
        void mint();
      }
    };
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [code, mint]);

  useEffect(() => {
    if (problem !== "offline") return;
    const retry = () => void mint();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [problem, mint]);

  const close = () => (window.history.length > 1 ? router.back() : router.push("/hoy"));
  const left = code ? Math.max(0, Math.ceil((code.expiresAt - now) / 1000)) : 0;

  return (
    <div className="c-ground c-ground--dark">
      <main id="panel-codigo" className="c-screen c-screen--dark">
        <header className="c-head">
          <h1 className="c-h1 c-h1--code">{t("title")}</h1>
          <button type="button" className="c-close" onClick={close} aria-label={t("close")}><CloseGlyph /></button>
        </header>
        <p className="c-soft" style={{ padding: "10px 0 18px" }}>{t("intro")}</p>

        {problem && !code ? (
          <LoadProblem dark paused={problem === "offline"} onRetry={() => void mint()} />
        ) : (
          <>
            <MemberCodeCard code={code} />
            <div className="c-head" style={{ minHeight: 44, paddingTop: 12, fontSize: 15 }}>
              {code ? (
                <>
                  <span>
                    {t("renews")} <span className="c-num">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
                  </span>
                  <button type="button" className="c-link" onClick={() => void mint()}>{t("renew")}</button>
                </>
              ) : (
                <span role="status">{t("loading")}</span>
              )}
            </div>
          </>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16, paddingTop: 16, borderTop: "1px solid rgba(246,234,219,0.18)" }}>
          <p className="c-soft c-small">{t("not_points")}</p>
          <Link href="/sumar-visita" className="c-btn c-btn--cream">{t("add_visit")}</Link>
        </div>
      </main>
    </div>
  );
}
