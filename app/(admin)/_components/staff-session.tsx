"use client";

import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useEffect, useState, type FormEvent } from "react";
import { getFirebaseAuth } from "../../../src/auth/firebase";

/** Firebase session and sign-in form state shared by the staff inventory apps. */
export function useStaffSession(startError: string) {
  const [session, setSession] = useState<{ uid: string; email: string } | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  useEffect(() => {
    try {
      return onAuthStateChanged(getFirebaseAuth(), (u) =>
        setSession(u ? { uid: u.uid, email: u.email ?? "" } : null)
      );
    } catch {
      setError(startError);
      setSession(null);
    }
  }, [startError]);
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
  async function logout() {
    try {
      await signOut(getFirebaseAuth());
    } catch {
      setError("No pudimos cerrar la sesión. Inténtalo de nuevo.");
    }
  }
  return { session, error, busy, email, setEmail, password, setPassword, login, logout };
}

export function StaffSignInForm({
  idPrefix,
  staff
}: {
  idPrefix: string;
  staff: ReturnType<typeof useStaffSession>;
}) {
  return (
    <form onSubmit={staff.login}>
      <label htmlFor={`${idPrefix}-email`}>Correo</label>
      <input
        id={`${idPrefix}-email`}
        type="email"
        autoComplete="username"
        required
        value={staff.email}
        onChange={(e) => staff.setEmail(e.target.value)}
      />
      <label htmlFor={`${idPrefix}-password`}>Contraseña</label>
      <input
        id={`${idPrefix}-password`}
        type="password"
        autoComplete="current-password"
        required
        value={staff.password}
        onChange={(e) => staff.setPassword(e.target.value)}
      />
      {staff.error && <p role="alert">{staff.error}</p>}
      <button className="stock-button" disabled={staff.busy}>
        {staff.busy ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
