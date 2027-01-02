"use client";
import { useState } from "react";
import Link from "next/link";
import { StaffSignInForm, useStaffSession } from "../../_components/staff-session";
import { KitchenWorkspace } from "./KitchenWorkspace";
export function KitchenApp() {
  const staff = useStaffSession("No pudimos iniciar la sesión de cocina.");
  const { session, error } = staff;
  const [blocked, setBlocked] = useState(false);
  return (
    <div className="stock-shell kitchen-shell">
      <header className="kitchen-top" inert={blocked}>
        <Link href="/admin-console">Admin</Link>
        {/* Full load: /staff has its own geolocation Permissions-Policy. */}
        <a href="/staff">Mi jornada</a>
        <nav aria-label="Inventarios">
          <Link href="/stock">Stock de barra</Link>
          <Link href="/stock-cocina" aria-current="page">
            Stock de cocina
          </Link>
          <Link href="/compras-cocina">Compras de cocina</Link>
        </nav>
        {session && (
          <button className="stock-text-button" onClick={() => !blocked && void staff.logout()}>
            Salir
          </button>
        )}
      </header>
      {session && error && (
        <p className="kitchen-callout" role="alert">
          {error}
        </p>
      )}
      {session === undefined ? (
        <main className="kitchen-signin" role="status">
          Abriendo sesión…
        </main>
      ) : session ? (
        <KitchenWorkspace
          key={session.uid}
          accountId={session.uid}
          accountEmail={session.email}
          onBlockingChange={setBlocked}
          onReauthenticate={() => void staff.logout()}
        />
      ) : (
        <main className="kitchen-signin">
          <p className="stock-mono">ADMIN · COCINA</p>
          <h1>Stock de cocina</h1>
          <p>Entra con tu cuenta de staff.</p>
          <StaffSignInForm idPrefix="kitchen" staff={staff} />
        </main>
      )}
    </div>
  );
}
