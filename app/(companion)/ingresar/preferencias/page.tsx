"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { readDraft, writeDraft } from "../../../../src/lib/onboardingDraft";
import { DRINKS, MILKS, preferenceLabel } from "../../../../src/companion/preferences";
import { OnboardingScreen } from "../../../../src/companion/ui/Onboarding";
import { Input } from "../../../../src/ui/Input";

export default function PreferencesPage() {
  const t = useTranslations("signIn");
  const common = useTranslations("common");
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
      step={t("step", { step: 3, total: 4 })}
      title={t("name_title")}
      intro={t("name_intro")}
    >
      <form
        className="c-form"
        style={{ gap: 24 }}
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) onContinue();
        }}
      >
        <Input
          label={common("name_label")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="given-name"
        />
        <Choice id="label-drink" label={t("drink")} options={DRINKS} value={drink} onChange={setDrink} />
        <Choice id="label-milk" label={t("milk")} options={MILKS} value={milk} onChange={setMilk} />
        <div className="c-field">
          <label htmlFor="pref-note">{t("note")}</label>
          <textarea
            id="pref-note"
            className="c-textarea"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t("note_placeholder")}
            rows={2}
          />
        </div>
        <div className="c-actions" style={{ paddingTop: 0 }}>
          <button type="submit" className="c-btn" disabled={name.trim().length === 0}>{common("continue")}</button>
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
  const t = useTranslations("preferences");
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
            {preferenceLabel(option, t)}
          </button>
        ))}
      </div>
    </div>
  );
}
