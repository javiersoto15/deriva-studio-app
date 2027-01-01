"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "../../../../src/auth/provider";

/**
 * Members who are already signed in go to Hoy. The offer to sign in appears
 * only once we know there is no session, so it never flashes at a member.
 */
export function WelcomeActions() {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") router.replace("/hoy");
  }, [status, router]);

  if (status !== "anonymous") {
    return (
      <div className="c-actions c-late" role="status">
        <p className="c-soft">Abriendo Deriva…</p>
      </div>
    );
  }
  return (
    <>
      <p className="c-rise" style={{ paddingTop: 12 }}>
        Junta puntos con tus boletas, canjéalos en la barra y guarda lo que te gusta de la carta.
      </p>
      <div className="c-actions">
        <Link href="/ingresar" className="c-btn">Ingresar o crear mi cuenta</Link>
        <p className="c-num c-soft" style={{ paddingTop: 4, fontSize: 13, lineHeight: "18px" }}>Magnere 1570, Local 105, Providencia</p>
      </div>
    </>
  );
}
