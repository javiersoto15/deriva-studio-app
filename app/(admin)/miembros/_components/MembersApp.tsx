"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { StaffSignInForm, useStaffSession } from "../../_components/staff-session";
import type { Loaded } from "./data";
import { DeletionsView } from "./DeletionsView";
import { FeedbackView } from "./FeedbackView";
import { ClaimsView } from "./Queues";
import { RefundsView } from "./RefundsView";
import { RewardsView } from "./RewardsView";
import { SummaryView } from "./SummaryView";

const VIEWS = { summary: "Resumen", rewards: "Recompensas", claims: "Boletas", refunds: "Devoluciones", deletions: "Bajas", feedback: "Opiniones" } as const;
export type View = keyof typeof VIEWS;

export function MembersApp() {
  const staff = useStaffSession("No pudimos iniciar la sesión.");
  const [view, setView] = useState<View>("summary");

  return (
    <div className="stock-shell">
      <header className="stock-bar mb-bar">
        <Link href="/admin-console" className="stock-bar__brand"><span className="stock-bar__diamond" aria-hidden="true" />Admin</Link>
        {staff.session && <button type="button" className="stock-text-button" onClick={() => void staff.logout()}>Salir</button>}
      </header>
      <main className="stock-main mb-main">
        {staff.session === undefined ? (
          <p role="status">Abriendo sesión…</p>
        ) : staff.session === null ? (
          <div className="mb-signin">
            <h1>Miembros</h1>
            <p>Entra con tu cuenta de administración.</p>
            <StaffSignInForm idPrefix="miembros" staff={staff} />
          </div>
        ) : (
          <>
            <div className="stock-heading"><h1>Miembros</h1></div>
            {staff.error && <p className="stock-inline-error" role="alert">{staff.error}</p>}
            <nav className="mb-tabs" aria-label="Secciones de Miembros">
              {(Object.keys(VIEWS) as View[]).map((key) => (
                <button key={key} type="button" aria-current={view === key ? "page" : undefined} onClick={() => setView(key)}>
                  {VIEWS[key]}
                </button>
              ))}
            </nav>
            {view === "summary" && <SummaryView onOpen={setView} />}
            {view === "rewards" && <RewardsView />}
            {view === "claims" && <ClaimsView />}
            {view === "refunds" && <RefundsView />}
            {view === "deletions" && <DeletionsView />}
            {view === "feedback" && <FeedbackView />}
          </>
        )}
      </main>
    </div>
  );
}

const PROBLEMS: Record<number, string> = {
  0: "Sin conexión. Revisa tu internet y vuelve a intentar.",
  401: "Tu sesión terminó. Sal y vuelve a entrar.",
  403: "Tu cuenta no tiene acceso. Solo administración y dirección pueden ver esta sección.",
  404: "Esta sección todavía no está disponible en el servidor.",
  501: "Esta sección todavía no está disponible en el servidor."
};

/** Loading, failure and stale states shared by every view. */
export function Loads<T>({ from, children }: { from: Loaded<T>; children: (data: T) => ReactNode }) {
  if (from.data === undefined && from.loading) return <p className="mb-wait" role="status">Cargando…</p>;
  return (
    <>
      {from.status !== null && (
        <div className="stock-banner" role="alert">
          <span>{PROBLEMS[from.status] ?? "El servidor no respondió bien. Vuelve a intentar en un momento."}</span>
          {![401, 403].includes(from.status) && (
            <button type="button" className="stock-text-button" disabled={from.loading} onClick={from.reload}>
              {from.loading ? "Cargando…" : "Volver a intentar"}
            </button>
          )}
        </div>
      )}
      {from.data !== undefined && <div aria-busy={from.loading}>{children(from.data)}</div>}
    </>
  );
}
