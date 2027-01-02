"use client";
import { useState } from "react";
import Link from "next/link";
import { StaffSignInForm, useStaffSession } from "../../_components/staff-session";
import { SalonWorkspace } from "./SalonWorkspace";
export function SalonApp() {
  const staff = useStaffSession("No pudimos iniciar la sesión de Salón.");
  const { session, error } = staff;
  const [blocked, setBlocked] = useState(false);
  return (
    <div className="stock-shell salon-shell">
      <header className="salon-top" inert={blocked}>
        <Link href="/admin-console">Admin</Link>
        {/* Full load: /staff has its own geolocation Permissions-Policy. */}
        <a href="/staff">Mi jornada</a>
        <nav aria-label="Inventario">
          <Link href="/stock-salon" aria-current="page">
            Stock Salón
          </Link>
        </nav>
        {session && (
          <button className="stock-text-button" onClick={() => !blocked && void staff.logout()}>
            Salir
          </button>
        )}
      </header>
      {session && error && (
        <p className="salon-alert" role="alert">
          {error}
        </p>
      )}
      {session === undefined ? (
        <main className="salon-signin" role="status">
          Abriendo sesión…
        </main>
      ) : session ? (
        <SalonWorkspace
          key={session.uid}
          accountId={session.uid}
          accountEmail={session.email}
          onBlockingChange={setBlocked}
          onReauthenticate={() => void staff.logout()}
        />
      ) : (
        <main className="salon-signin">
          <p className="stock-mono">ADMIN · SALÓN</p>
          <h1>Stock Salón</h1>
          <p>Entra con tu cuenta autorizada para Salón.</p>
          <StaffSignInForm idPrefix="salon" staff={staff} />
        </main>
      )}
    </div>
  );
}
