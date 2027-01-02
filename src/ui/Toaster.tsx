"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { CloseGlyph } from "../companion/ui/Glyphs";
import { useToast, type Toast } from "../lib/useToast";

/**
 * One message at a time, at the top so it never covers the main action or the
 * tab bar. It can be closed and leaves on its own.
 */
function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const t = useTranslations("status");
  const copy = useTranslations("toast");
  const alert = toast.variant === "warn" || toast.variant === "error";
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, toast.durationMs ?? 4000);
    return () => window.clearTimeout(timer);
  }, [toast.durationMs, onDismiss]);

  return (
    <div className="c-toast" role={alert ? "alert" : "status"}>
      <div>
        <b>{copy(toast.message)}</b>
        {copy(`${toast.message}_body`)}
      </div>
      <button type="button" onClick={onDismiss} aria-label={t("dismiss")}>
        <CloseGlyph />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useToast((s) => s.toasts);
  const dismiss = useToast((s) => s.dismiss);
  const pendingRedirect = useToast((s) => s.pendingRedirect);
  const setPendingRedirect = useToast((s) => s.setPendingRedirect);
  const router = useRouter();

  // Bridge: non-hook error handlers set pendingRedirect; we navigate here.
  const lastRedirectRef = useRef<string | null>(null);
  useEffect(() => {
    if (pendingRedirect && pendingRedirect !== lastRedirectRef.current) {
      lastRedirectRef.current = pendingRedirect;
      router.replace(pendingRedirect);
      // Clear so subsequent identical redirects can fire
      const clearHandle = window.setTimeout(() => {
        setPendingRedirect(null);
        lastRedirectRef.current = null;
      }, 250);
      return () => window.clearTimeout(clearHandle);
    }
  }, [pendingRedirect, router, setPendingRedirect]);

  const active = toasts[0];
  const activeId = active?.id;
  const dismissActive = useRef(() => {});
  dismissActive.current = () => {
    if (activeId) dismiss(activeId);
  };
  const stableDismiss = useRef(() => dismissActive.current()).current;

  return (
    <div className="c-toasts" aria-live="polite">
      {active && <ToastCard key={active.id} toast={active} onDismiss={stableDismiss} />}
    </div>
  );
}
