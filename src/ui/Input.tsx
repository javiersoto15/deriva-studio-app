"use client";

import { type InputHTMLAttributes, useId, type ReactNode } from "react";

export type InputProps = {
  label?: ReactNode;
  prefix?: ReactNode;
  caption?: ReactNode;
  error?: boolean;
  /** Codes and phone numbers. */
  mono?: boolean;
} & InputHTMLAttributes<HTMLInputElement>;

export function Input({ label, prefix, caption, error = false, mono = false, disabled = false, id, ...rest }: InputProps) {
  const reactId = useId();
  const inputId = id ?? `input-${reactId}`;
  const captionId = caption ? `${inputId}-caption` : undefined;
  return (
    <div className="c-field">
      {label && <label htmlFor={inputId}>{label}</label>}
      <div className="c-field__box" data-error={error} data-disabled={disabled}>
        {prefix && <span className="c-field__prefix">{prefix}</span>}
        <input
          {...rest}
          id={inputId}
          aria-invalid={error || undefined}
          aria-describedby={captionId ?? rest["aria-describedby"]}
          disabled={disabled}
          className={`c-field__input${mono ? " c-field__input--mono" : ""}`}
        />
      </div>
      {caption && <div id={captionId} className="c-field__caption">{caption}</div>}
    </div>
  );
}
