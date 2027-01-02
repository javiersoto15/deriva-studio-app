"use client";

import { useTranslations } from "next-intl";
import { type ChangeEvent, type KeyboardEvent, useRef } from "react";

export type OtpGridProps = {
  value: string[];
  onChange: (next: string[]) => void;
  length?: number;
  disabled?: boolean;
  error?: boolean;
  ariaLabel?: string;
  describedById?: string;
};

/** One box per digit. Accepts a code typed, pasted or filled from the SMS. */
export function OtpGrid({ value, onChange, length = 6, disabled, error, ariaLabel, describedById }: OtpGridProps) {
  const t = useTranslations("common");
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  function onDigit(i: number, e: ChangeEvent<HTMLInputElement>) {
    const typed = e.target.value.replace(/\D/g, "");
    // A pasted or autofilled code arrives whole in one box.
    if (typed.length > 2) {
      onChange(Array.from({ length }, (_, index) => typed[index] ?? ""));
      refs.current[Math.min(typed.length, length) - 1]?.focus();
      return;
    }
    const next = Array.from({ length }, (_, index) => value[index] ?? "");
    next[i] = typed.slice(-1);
    onChange(next);
    if (typed && i < length - 1) refs.current[i + 1]?.focus();
  }

  function onKey(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !value[i] && i > 0) refs.current[i - 1]?.focus();
  }

  return (
    <div
      role="group"
      aria-label={ariaLabel ?? t("code_group", { count: length })}
      aria-describedby={describedById}
      className="c-otp"
      data-error={error || undefined}
    >
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          value={value[i] ?? ""}
          onChange={(e) => onDigit(i, e)}
          onKeyDown={(e) => onKey(i, e)}
          onFocus={(e) => e.currentTarget.select()}
          disabled={disabled}
          aria-invalid={error || undefined}
          aria-label={t("code_digit", { index: i + 1, count: length })}
        />
      ))}
    </div>
  );
}
