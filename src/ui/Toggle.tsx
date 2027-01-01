"use client";

import { useId } from "react";

/** A setting with its explanation. The whole row is the switch. */
export function ToggleRow({
  checked,
  onChange,
  label,
  description
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      aria-describedby={description ? `${id}-description` : undefined}
      className="c-toggle"
      onClick={() => onChange(!checked)}
    >
      <span>
        <strong id={`${id}-label`}>{label}</strong>
        {description ? <span id={`${id}-description`} className="c-soft c-small">{description}</span> : null}
      </span>
      <span className="c-toggle__track" aria-hidden="true"><span /></span>
    </button>
  );
}
