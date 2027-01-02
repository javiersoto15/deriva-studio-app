"use client";

import { onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut } from "firebase/auth";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { getFirebaseAuth } from "../../../../src/auth/firebase";
import { monthOf } from "../../../../src/staff/attendance";
import { createAttendanceApi } from "../../../../src/staff/client";
import { readLocationOnce } from "../../../../src/staff/location";
import { googleProvider } from "../../../../src/staff/login";
import { canReview, INITIAL_REVIEW, ReviewSession } from "../../../../src/staff/review";
import { AttendanceSession, INITIAL_STATE } from "../../../../src/staff/session";
import { canSeeTeam, INITIAL_TEAM, TeamSession } from "../../../../src/staff/team";
import { Login } from "./Login";
import { SessionBar } from "./SessionBar";
import { StaffDashboard } from "./StaffDashboard";

const TICK_MS = 10_000;

type Account = { uid: string; email: string; google: boolean };

export function StaffApp() {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      return onAuthStateChanged(getFirebaseAuth(), (user) => {
        setAccount(
          user && {
            uid: user.uid,
            email: user.email ?? "",
            google: user.providerData.some(({ providerId }) => providerId === "google.com")
          }
        );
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
      {account === undefined ? (
        <p className="stock-status-line" role="status">
          Abriendo sesión…
        </p>
      ) : account ? (
        <Workspace key={account.uid} account={account} message={message} onExpired={expire} onLeave={() => void leave()} />
      ) : (
        <Login
          message={message}
          onMessage={setMessage}
          onPassword={(email, password) => signInWithEmailAndPassword(getFirebaseAuth(), email, password)}
          onGoogle={async () => signInWithPopup(getFirebaseAuth(), googleProvider())}
        />
      )}
    </div>
  );
}

/** Keyed by account, so nothing here, the name in the bar included, outlives a change of user. */
function Workspace({
  account,
  message,
  onExpired,
  onLeave
}: {
  account: Account;
  message: string;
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

  const owner = canSeeTeam(state.attendance?.role);
  const [teamSession, setTeamSession] = useState<TeamSession | null>(null);

  useEffect(() => {
    if (!owner) return;
    const next = new TeamSession({
      api: createAttendanceApi(account.uid, () => getFirebaseAuth().currentUser),
      onSessionExpired: onExpired
    });
    setTeamSession(next);
    const wake = () => {
      if (document.visibilityState === "visible") void next.load();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      next.dispose();
      setTeamSession(null);
    };
  }, [owner, account.uid, onExpired]);

  const teamState = useSyncExternalStore(
    teamSession?.subscribe ?? noSubscription,
    teamSession?.getState ?? initialTeam,
    initialTeam
  );
  const elapsedMs = Math.max(0, now - state.receivedAt);
  const currentMonth = state.attendance ? monthOf(Date.parse(state.attendance.now) + elapsedMs) : "";

  // Loads the roster first, then again after each own punch and each settled decision.
  const revision = state.attendance?.revision;
  const deciding = reviewState.deciding !== null;
  useEffect(() => {
    if (teamSession && currentMonth && !deciding) void teamSession.load(teamSession.getState().month || currentMonth);
  }, [teamSession, currentMonth, revision, deciding]);

  return (
    <>
      <SessionBar attendance={state.attendance} email={account.email} onLeave={onLeave} />
      {message && (
        <p className="staff-session-error" role="alert">
          {message}
        </p>
      )}
      <StaffDashboard
        team={
          owner
            ? {
                state: teamState,
                currentMonth,
                elapsedMs: Math.max(0, now - teamState.receivedAt),
                onMonth: (month) => void teamSession?.load(month),
                onRefresh: () => void teamSession?.load()
              }
            : undefined
        }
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
        google={account.google}
        elapsedMs={elapsedMs}
        onPunch={(action) => void session?.punch(action)}
        onRetry={() => void session?.retry()}
        onRefresh={() => void session?.refresh()}
        onLeave={onLeave}
      />
    </>
  );
}

const noSubscription = () => () => {};
const initialState = () => INITIAL_STATE;
const initialReview = () => INITIAL_REVIEW;
const initialTeam = () => INITIAL_TEAM;
