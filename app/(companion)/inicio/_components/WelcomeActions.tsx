"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "../../../../src/auth/provider";
import { LanguageChoice } from "../../../../src/companion/ui/LanguageChoice";

/**
 * Members who are already signed in go to Hoy. The offer to sign in appears
 * only once we know there is no session, so it never flashes at a member.
 */
export function WelcomeActions() {
  const t = useTranslations("welcome");
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") router.replace("/hoy");
  }, [status, router]);

  if (status !== "anonymous") {
    return (
      <div className="c-actions c-late" role="status">
        <p className="c-soft">{t("opening")}</p>
      </div>
    );
  }
  return (
    <>
      <p className="c-rise" style={{ paddingTop: 12 }}>
        {t("body")}
      </p>
      <div className="c-actions">
        <Link href="/ingresar" className="c-btn">{t("enter")}</Link>
        <p className="c-num c-soft" style={{ paddingTop: 4, fontSize: 13, lineHeight: "18px" }}>Magnere 1570, Local 105, Providencia</p>
        <LanguageChoice />
      </div>
    </>
  );
}
