"use client";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { getFirebaseAuth } from "../../../../src/auth/firebase";
import { PurchasingWorkspace } from "./PurchasingWorkspace";

export function PurchasingApp() {
  const [session, setSession] = useState<{ uid: string; email: string } | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  useEffect(() => {
    try {
      return onAuthStateChanged(getFirebaseAuth(), (u) => setSession(u ? { uid: u.uid, email: u.email ?? "" } : null));
    } catch {
      setError("No pudimos iniciar la sesión.");
      setSession(null);
    }
  }, []);
  async function login(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
      setPassword("");
    } catch {
      setError("No pudimos entrar. Revisa tu correo, contraseña y conexión.");
    } finally {
      setBusy(false);
    }
  }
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
          <form onSubmit={login}>
            <label htmlFor="kp-email">Correo</label>
            <input id="kp-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <label htmlFor="kp-password">Contraseña</label>
            <input
              id="kp-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <p role="alert">{error}</p>}
            <button className="stock-button" disabled={busy}>
              {busy ? "Entrando…" : "Entrar"}
            </button>
          </form>
        </main>
      )}
    </div>
  );
}
