"use client";
import { signOut } from "firebase/auth";
import Link from "next/link";
import { getFirebaseAuth } from "../../../../src/auth/firebase";
import { StaffSignInForm, useStaffSession } from "../../_components/staff-session";
import { PurchasingWorkspace } from "./PurchasingWorkspace";

export function PurchasingApp() {
  const staff = useStaffSession("No pudimos iniciar la sesión.");
  const { session } = staff;
  return (
    <div className="stock-shell kitchen-shell kp">
      <header className="kitchen-top">
        <Link href="/admin-console">Admin</Link>
        {/* Full load: /staff has its own geolocation Permissions-Policy. */}
        <a href="/staff">Mi jornada</a>
        <nav aria-label="Inventarios">
          <Link href="/stock">Stock de barra</Link>
          <Link href="/stock-cocina">Stock de cocina</Link>
          <Link href="/compras-cocina" aria-current="page">
            Compras de cocina
          </Link>
        </nav>
        {session && (
          <button className="stock-text-button" onClick={() => void signOut(getFirebaseAuth())}>
            Salir
          </button>
        )}
      </header>
      {session === undefined ? (
        <main className="kitchen-signin" role="status">
          Abriendo sesión…
        </main>
      ) : session ? (
        <PurchasingWorkspace key={session.uid} accountEmail={session.email} />
      ) : (
        <main className="kitchen-signin">
          <p className="stock-mono">ADMIN · COCINA</p>
          <h1>Compras de cocina</h1>
          <p>Entra con tu cuenta de encargada o dueña.</p>
          <StaffSignInForm idPrefix="kp" staff={staff} />
        </main>
      )}
    </div>
  );
}
