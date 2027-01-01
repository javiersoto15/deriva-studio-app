"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { readDraft, writeDraft } from "../../../../src/lib/onboardingDraft";
import { OnboardingScreen } from "../../../../src/companion/ui/Onboarding";
import { Input } from "../../../../src/ui/Input";

const DRINKS = ["Cortado", "Flat white", "Americano", "Filtrado V60", "Latte", "Mate"];
const MILKS = ["Entera", "Avena", "Almendra", "Sin leche"];

export default function PreferencesPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [drink, setDrink] = useState<string>();
  const [milk, setMilk] = useState<string>();
  const [note, setNote] = useState("");

  // Hydrate from sessionStorage so a back-nav from consent keeps the form.
  useEffect(() => {
    const draft = readDraft();
    if (draft.name) setName(draft.name);
    if (draft.favorite_drink) setDrink(draft.favorite_drink);
    if (draft.milk) setMilk(draft.milk);
    if (draft.note) setNote(draft.note);
  }, []);

  function onContinue() {
    // No API call here — the member row doesn't exist yet. The full envelope
    // (name + preferences + consent) is POSTed to /members in the consent
    // step. We just persist the draft so consent has everything it needs.
    writeDraft({ name: name.trim(), favorite_drink: drink, milk, note });
    router.push("/ingresar/consentimiento");
  }

  return (
    <OnboardingScreen
      backHref="/ingresar/verificar"
      step="Paso 3 de 4"
      title="¿Cómo te llamamos?"
      intro="Con tu nombre basta. Lo demás es opcional y nos ayuda a recordar cómo tomas tu café."
    >
      <form
        className="c-form"
        style={{ flex: 1, gap: 24, paddingTop: 24 }}
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) onContinue();
        }}
      >
        <Input
          label="Tu nombre"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="given-name"
        />
        <Choice id="label-drink" label="Bebida favorita" options={DRINKS} value={drink} onChange={setDrink} />
        <Choice id="label-milk" label="Leche" options={MILKS} value={milk} onChange={setMilk} />
        <div className="c-field">
          <label htmlFor="pref-note">Algo que debamos saber</label>
          <textarea
            id="pref-note"
            className="c-textarea"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Por ejemplo: sin azúcar"
            rows={2}
          />
        </div>
        <div className="c-actions" style={{ paddingTop: 0 }}>
          <button type="submit" className="c-btn" disabled={name.trim().length === 0}>Continuar</button>
        </div>
      </form>
    </OnboardingScreen>
  );
}

/** Optional single choice. Tapping the selected option clears it. */
function Choice({
  id,
  label,
  options,
  value,
  onChange
}: {
  id: string;
  label: string;
  options: readonly string[];
  value: string | undefined;
  onChange: (next: string | undefined) => void;
}) {
  return (
    <div className="c-field">
      <span id={id} className="c-label">{label}</span>
      <div role="group" aria-labelledby={id} className="c-wrap">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            className="c-chip"
            aria-pressed={option === value}
            onClick={() => onChange(option === value ? undefined : option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
