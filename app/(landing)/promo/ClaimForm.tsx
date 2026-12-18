"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { claimTgcCoffee } from "../../../src/server/tgc-claim";
import { TGC_SHOP, TGC_WINDOW_LABEL, type ClaimState } from "../../../src/lib/tgc-promo";

const initial: ClaimState = { status: "idle" };

// Seconds left before the backend wants another try (429 / 503).
function useCooldown(state: ClaimState): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (state.status !== "throttled" && state.status !== "unavailable") {
      setLeft(0);
      return;
    }
    const until = Date.now() + state.retryAfter * 1000;
    setLeft(state.retryAfter);
    const id = window.setInterval(() => {
      const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [state]);
  return left;
}

export function ClaimForm() {
  const [state, action, pending] = useActionState(claimTgcCoffee, initial);
  const cooldown = useCooldown(state);

  if (state.status === "accepted") {
    return (
      <div className="pr-done" role="status" aria-live="polite">
        <p className="pr-label pr-label--ochre">Listo</p>
        <h2 className="pr-done__title">Revisa tu correo.</h2>
        <p className="pr-done__body">
          Si <strong>{state.email || "tu correo"}</strong> no había pedido su café, en unos
          minutos te llega un correo con tu código QR.
        </p>
        <p className="pr-done__body">
          Muéstralo en la barra de {TGC_SHOP.street}. Si no aparece, revisa spam o
          promociones.
        </p>
        <Link className="pr-link" href="/menu">
          Ver la carta →
        </Link>
      </div>
    );
  }

  if (state.status === "closed") {
    return (
      <div className="pr-done" role="status" aria-live="polite">
        <p className="pr-label pr-label--ochre">Registro no disponible</p>
        <h2 className="pr-done__title">Ahora no estamos recibiendo inscripciones.</h2>
        <p className="pr-done__body">
          El café de regalo se pide {TGC_WINDOW_LABEL}. Igual te esperamos en{" "}
          {TGC_SHOP.street}, {TGC_SHOP.commune}.
        </p>
        <Link className="pr-link" href="/menu">
          Ver la carta →
        </Link>
      </div>
    );
  }

  const invalid = state.status === "invalid";
  const message = messageFor(state, cooldown);
  const blocked = pending || cooldown > 0;

  return (
    <form className="pr-form" action={action}>
      <label className="pr-label" htmlFor="pr-email">
        Tu correo
      </label>
      <input
        id="pr-email"
        className="pr-input"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        maxLength={254}
        placeholder="nombre@correo.cl"
        aria-invalid={invalid || undefined}
        aria-describedby={message ? "pr-msg" : "pr-note"}
      />

      {/* Honeypot — hidden from people, tempting to bots. */}
      <label className="pr-hp" aria-hidden="true">
        Empresa
        <input name="company" tabIndex={-1} autoComplete="off" />
      </label>

      {message ? (
        <p id="pr-msg" className="pr-msg" role="alert">
          {message}
        </p>
      ) : null}

      <button className="pr-submit" type="submit" disabled={blocked}>
        {pending
          ? "Enviando…"
          : cooldown > 0
            ? `Prueba en ${cooldown} s`
            : "Quiero mi café →"}
      </button>
      <p id="pr-note" className="pr-note">
        Usamos tu correo solo para enviarte el código. Sin newsletter.{" "}
        <Link href="/privacidad">Privacidad</Link>
      </p>
    </form>
  );
}

function messageFor(state: ClaimState, cooldown: number): string | null {
  switch (state.status) {
    case "invalid":
      return "Revisa el correo: parece que le falta algo.";
    case "throttled":
      return cooldown > 0
        ? `Hiciste varios intentos seguidos. Prueba otra vez en ${cooldown} s.`
        : "Ya puedes intentarlo de nuevo.";
    case "unavailable":
      return cooldown > 0
        ? `Estamos recibiendo muchas solicitudes. Prueba otra vez en ${cooldown} s.`
        : "Ya puedes intentarlo de nuevo.";
    case "error":
      return "No pudimos conectarnos. Revisa tu señal y vuelve a intentarlo.";
    default:
      return null;
  }
}
