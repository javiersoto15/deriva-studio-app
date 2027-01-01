"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { readDraft, writeDraft } from "../../../../src/lib/onboardingDraft";
import { FormError, OnboardingScreen } from "../../../../src/companion/ui/Onboarding";
import { Input } from "../../../../src/ui/Input";

// Optional email-capture step in phone-first signup. Slots between
// /ingresar/verificar (phone OTP success) and /ingresar/preferencias.
//
// We don't queue the Firebase verification action link here — the user has
// no Deriva user_profile yet, so POST /me/email would 404. Instead the email
// is captured into the onboarding draft and shipped inside the POST /members
// body at the consent step. After member creation succeeds, the consent
// page calls POST /me/email to trigger the backend's Firebase-action-link
// + Resend pipeline.
//
// Skip is a first-class action: the user can always add email later from
// /estudio via EmailAddSheet.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function IngresarEmailPage() {
  const router = useRouter();
  const [email, setEmail] = useState(readDraft().email ?? "");
  const [error, setError] = useState<string | null>(null);

  function onContinue(event: FormEvent) {
    event.preventDefault();
    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setError("Revisa que el email esté bien escrito.");
      return;
    }
    writeDraft({ email: value });
    router.push("/ingresar/preferencias");
  }

  function onSkip() {
    // Clear any half-typed email to avoid an accidentally-stored value
    // arriving at /members POST.
    writeDraft({ email: undefined });
    router.push("/ingresar/preferencias");
  }

  return (
    <OnboardingScreen
      step="Opcional"
      title="¿Sumas tu email?"
      intro="Queda como contacto de tu cuenta. Te enviaremos un enlace para confirmarlo."
    >
      <form onSubmit={onContinue} noValidate className="c-form" style={{ flex: 1, paddingTop: 24 }}>
        <Input
          label="Tu email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          placeholder="nombre@correo.cl"
          value={email}
          error={Boolean(error)}
          onChange={(event) => {
            setEmail(event.target.value);
            if (error) setError(null);
          }}
        />
        {error ? <FormError>{error}</FormError> : null}
        <div className="c-actions">
          <button type="submit" className="c-btn" disabled={email.trim().length === 0}>Continuar</button>
          <button type="button" className="c-btn c-btn--outline" onClick={onSkip}>Ahora no</button>
          <p className="c-soft c-small" style={{ textAlign: "center" }}>Puedes sumarlo después en Cuenta.</p>
        </div>
      </form>
    </OnboardingScreen>
  );
}
