"use client";

import { type FormEvent, useEffect, useState } from "react";
import { parseIdentityConflict, useAddEmail, type IdentityConflict } from "../api/hooks";
import { setEmailVerificationReturn } from "../lib/emailVerificationReturn";
import { Input } from "./Input";
import { Sheet } from "./Sheet";

// Add or change the member's email. Wires POST /me/email and handles the
// canonical 409 IdentityConflict body inline per the email_taken Paper mock
// (artboard 47H-1). Queues a Firebase verification action server-side; the
// user sees a "Mándame el enlace" CTA followed by a success state with the
// resend hint. Caller controls open/close; we own the form state.

export type EmailAddSheetProps = {
  open: boolean;
  onClose: () => void;
  // Optional initial value — used when the user picks "Cambiar" from a row
  // that already has an email so the field starts pre-populated.
  initialEmail?: string;
};

type SheetState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "queued"; email: string }
  | { kind: "conflict"; body: IdentityConflict; email: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function EmailAddSheet({ open, onClose, initialEmail }: EmailAddSheetProps) {
  const addEmail = useAddEmail();
  const [email, setEmail] = useState(initialEmail ?? "");
  const [state, setState] = useState<SheetState>({ kind: "idle" });

  // Reset state every time the sheet opens so a previous conflict or queued
  // success doesn't bleed into the next session.
  useEffect(() => {
    if (open) {
      setEmail(initialEmail ?? "");
      setState({ kind: "idle" });
    }
  }, [open, initialEmail]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!EMAIL_RE.test(value)) return;
    setState({ kind: "submitting" });
    try {
      setEmailVerificationReturn("/estudio");
      await addEmail.mutateAsync({ email: value });
      setState({ kind: "queued", email: value });
    } catch (err) {
      const conflict = parseIdentityConflict(err);
      if (conflict) {
        setState({ kind: "conflict", body: conflict, email: value });
        return;
      }
      // Non-conflict error already surfaced via global toast; back to idle.
      setState({ kind: "idle" });
    }
  }

  if (state.kind === "conflict") {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title="Este email ya tiene cuenta"
        footer={
          <>
            <button type="button" className="c-btn" onClick={() => setState({ kind: "idle" })}>Usar otro email</button>
            <button type="button" className="c-btn c-btn--outline" onClick={onClose}>Cerrar</button>
          </>
        }
      >
        <p className="c-soft">{state.body.message}</p>
        <p style={{ fontWeight: 700 }}>{state.email}</p>
      </Sheet>
    );
  }

  if (state.kind === "queued") {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title="Revisa tu correo"
        footer={<button type="button" className="c-btn" onClick={onClose}>Listo</button>}
      >
        <p className="c-soft">
          Te enviamos un enlace a <strong style={{ color: "var(--c-ink)" }}>{state.email}</strong>. Ábrelo para confirmar tu email.
        </p>
        <p className="c-soft">Si no lo ves, revisa la carpeta de spam.</p>
      </Sheet>
    );
  }

  const validEmail = EMAIL_RE.test(email.trim());
  const submitting = state.kind === "submitting";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={initialEmail ? "Cambia tu email" : "Suma tu email"}
      footer={
        <button type="submit" form="email-sheet-form" className="c-btn" disabled={!validEmail || submitting}>
          {submitting ? "Enviando…" : "Enviarme el enlace"}
        </button>
      }
    >
      <p className="c-soft">Te enviamos un enlace para confirmarlo.</p>
      <form id="email-sheet-form" onSubmit={onSubmit}>
        <Input
          label="Tu email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          placeholder="nombre@correo.cl"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={submitting}
        />
      </form>
    </Sheet>
  );
}
