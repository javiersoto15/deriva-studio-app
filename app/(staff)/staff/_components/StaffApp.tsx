"use client";

import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { getFirebaseAuth } from "../../../../src/auth/firebase";
import { createAttendanceApi } from "../../../../src/staff/client";
import { readLocationOnce } from "../../../../src/staff/location";
import { canReview, INITIAL_REVIEW, ReviewSession } from "../../../../src/staff/review";
import { AttendanceSession, INITIAL_STATE } from "../../../../src/staff/session";
import { StaffDashboard } from "./StaffDashboard";

const TICK_MS = 10_000;

type Account = { uid: string; email: string };

function loginMessage(error: unknown): string {
  switch ((error as { code?: unknown } | null)?.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "El correo o la contraseña no coinciden.";
    case "auth/invalid-email":
      return "Ingresa un correo válido.";
    case "auth/too-many-requests":
      return "Hay muchos intentos. Espera unos minutos.";
    case "auth/network-request-failed":
      return "Sin conexión. Revisa la red e inténtalo de nuevo.";
    default:
      return "No pudimos abrir la sesión. Inténtalo de nuevo.";
  }
}

export function StaffApp() {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      return onAuthStateChanged(getFirebaseAuth(), (user) => {
        setAccount(user ? { uid: user.uid, email: user.email ?? "" } : null);
        if (user) setMessage("");
      });
    } catch {
      setMessage("No pudimos iniciar la sesión en este dispositivo.");
      setAccount(null);
    }
  }, []);

  const leave = useCallback(async (reason = "") => {
    try {
      await signOut(getFirebaseAuth());
      setMessage(reason);
    } catch {
      setMessage("No pudimos cerrar la sesión. Inténtalo de nuevo.");
    }
  }, []);

  const expire = useCallback(
    () => void leave("Tu sesión expiró. Vuelve a entrar y revisa tu última marca."),
    [leave]
  );

  return (
    <div className="stock-shell staff-shell">
      {account && (
        <header className="stock-bar">
          <div className="stock-bar__brand">
            <span className="stock-bar__diamond" aria-hidden="true" />
            <span>Staff · Jornada</span>
          </div>
          <button type="button" className="stock-text-button" onClick={() => void leave()}>
            Salir
          </button>
        </header>
      )}
      {account && message && (
        <p className="staff-session-error" role="alert">
          {message}
        </p>
      )}
      {account === undefined ? (
        <p className="stock-status-line" role="status">
          Abriendo sesión…
        </p>
      ) : account ? (
        <Workspace key={account.uid} account={account} onExpired={expire} onLeave={() => void leave()} />
      ) : (
        <Login message={message} onMessage={setMessage} />
      )}
    </div>
  );
}

function Workspace({
  account,
  onExpired,
  onLeave
}: {
  account: Account;
  onExpired: () => void;
  onLeave: () => void;
}) {
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [now, setNow] = useState(0);

  // Created in the effect so Strict Mode's remount gets a live session.
  useEffect(() => {
    const next = new AttendanceSession({
      api: createAttendanceApi(account.uid, () => getFirebaseAuth().currentUser),
      locate: readLocationOnce,
      onSessionExpired: onExpired
    });
    setSession(next);
    void next.refresh();
    const tick = () => setNow(Date.now());
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      tick();
      void next.refresh();
    };
    const timer = window.setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      next.dispose();
    };
  }, [account.uid, onExpired]);

  const state = useSyncExternalStore(
    session?.subscribe ?? noSubscription,
    session?.getState ?? initialState,
    initialState
  );

  // The server enforces this too; other roles never request the queue.
  const reviewer = canReview(state.attendance?.role);
  const [reviewSession, setReviewSession] = useState<ReviewSession | null>(null);

  useEffect(() => {
    if (!reviewer) return;
    const next = new ReviewSession({
      api: createAttendanceApi(account.uid, () => getFirebaseAuth().currentUser),
      onSessionExpired: onExpired
    });
    setReviewSession(next);
    void next.refresh();
    const wake = () => {
      if (document.visibilityState === "visible") void next.refresh();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      next.dispose();
      setReviewSession(null);
    };
  }, [reviewer, account.uid, onExpired]);

  const reviewState = useSyncExternalStore(
    reviewSession?.subscribe ?? noSubscription,
    reviewSession?.getState ?? initialReview,
    initialReview
  );

  return (
    <StaffDashboard
      state={state}
      review={
        reviewer
          ? {
              state: reviewState,
              onDecide: (id, decision, reason) => void reviewSession?.decide(id, decision, reason),
              onRefresh: () => void reviewSession?.refresh()
            }
          : undefined
      }
      email={account.email}
      elapsedMs={Math.max(0, now - state.receivedAt)}
      onPunch={(action) => void session?.punch(action)}
      onRetry={() => void session?.retry()}
      onRefresh={() => void session?.refresh()}
      onLeave={onLeave}
    />
  );
}

const noSubscription = () => () => {};
const initialState = () => INITIAL_STATE;
const initialReview = () => INITIAL_REVIEW;

function Login({ message, onMessage }: { message: string; onMessage: (message: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      onMessage("Ingresa tu correo y contraseña.");
      return;
    }
    setBusy(true);
    onMessage("");
    try {
      await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
    } catch (error) {
      onMessage(loginMessage(error));
      setBusy(false);
    }
  }

  return (
    <main className="stock-login">
      <span className="stock-bar__diamond" aria-hidden="true" />
      <h1>Mi jornada</h1>
      <p>Entra con la misma cuenta que usas para el stock.</p>
      <form className="stock-login__form" onSubmit={submit} noValidate>
        <div className="stock-field">
          <label htmlFor="staff-email">Correo</label>
          <input
            id="staff-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-describedby="staff-login-error"
          />
        </div>
        <div className="stock-field">
          <label htmlFor="staff-password">Contraseña</label>
          <input
            id="staff-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-describedby="staff-login-error"
          />
        </div>
        <div id="staff-login-error" aria-live="assertive">
          {message && <p className="stock-inline-error">{message}</p>}
        </div>
        <button type="submit" className="stock-button" disabled={busy}>
          {busy ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}
