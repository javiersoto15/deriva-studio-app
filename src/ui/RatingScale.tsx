"use client";

import { useRef } from "react";

export type RatingScaleProps = {
  value: number; // 0 = none, 1..5
  onChange: (next: number) => void;
  labels?: [string, string]; // left/right anchor
  optionLabels: [string, string, string, string, string];
  ariaLabel?: string;
};

export function getNextRatingFromKey(current: number, key: string): number | null {
  if (key === "Home") return 1;
  if (key === "End") return 5;
  if (key === "ArrowLeft" || key === "ArrowUp") return current <= 1 ? 5 : current - 1;
  if (key === "ArrowRight" || key === "ArrowDown") return current >= 5 ? 1 : current + 1;
  return null;
}

export function RatingScale({ value, onChange, labels, optionLabels, ariaLabel = "Valoración de 1 a 5" }: RatingScaleProps) {
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  return (
    <div className="c-rating">
      <div role="radiogroup" aria-label={ariaLabel} className="c-rating__options">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n;
          return (
            <button
              key={n}
              ref={(element) => { optionRefs.current[n - 1] = element; }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={optionLabels[n - 1]}
              tabIndex={active || (value === 0 && n === 1) ? 0 : -1}
              onClick={() => onChange(n)}
              onKeyDown={(event) => {
                const next = getNextRatingFromKey(n, event.key);
                if (next === null) return;
                event.preventDefault();
                onChange(next);
                optionRefs.current[next - 1]?.focus();
              }}
            >
              {n}
            </button>
          );
        })}
      </div>
      {labels ? (
        <div className="c-head c-soft c-small">
          <span>{labels[0]}</span>
          <span>{labels[1]}</span>
        </div>
      ) : null}
    </div>
  );
}
