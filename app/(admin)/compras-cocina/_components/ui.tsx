"use client";
// Small shared primitives for /compras-cocina. Copper is only ever a bar or
// marker; attention text is #7A4A12 on #FBF3E8; oxblood marks blocking.
import { useEffect, useRef, type ReactNode } from "react";
import type { Chip as ChipT } from "../../../../src/kitchen-purchasing/copy";
import { SIN_DATO } from "../../../../src/kitchen-purchasing/format";

export function Chip({ chip }: { chip: ChipT }) {
  return <span className={`kp-chip kp-chip--${chip.tone}`}>{chip.label}</span>;
}

export function Banner({
  tone = "attention",
  title,
  children,
  actions,
  role,
}: {
  tone?: "attention" | "blocking" | "ok" | "info";
  title?: string;
  children?: ReactNode;
  actions?: ReactNode;
  role?: "alert" | "status";
}) {
  return (
    <div className={`kp-banner kp-banner--${tone}`} role={role ?? (tone === "blocking" ? "alert" : "status")}>
      <div className="kp-banner-body">
        {title && <strong>{title}</strong>}
        {children && <div>{children}</div>}
      </div>
      {actions && <div className="kp-banner-actions">{actions}</div>}
    </div>
  );
}

/** Renders "sin dato" visibly distinct from a real value. */
export function Value({ text, className = "" }: { text: string; className?: string }) {
  return <span className={`${className} ${text === SIN_DATO ? "kp-unknown" : ""}`.trim()}>{text}</span>;
}

export function Loading({ label = "Cargando…" }: { label?: string }) {
  return (
    <p className="kp-muted" role="status">
      {label}
    </p>
  );
}

/**
 * Modal sheet: full-height on phones, side panel on desktop. Traps initial
 * focus, closes on Escape and returns focus to the opener.
 */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  wide = false,
  labelledBy,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement;
    ref.current?.querySelector<HTMLElement>("[data-autofocus], h2")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);
  const id = labelledBy ?? "kp-sheet-title";
  return (
    <div className="kp-sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`kp-sheet ${wide ? "kp-sheet--wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={id}>
        <header className="kp-sheet-head">
          <h2 id={id} tabIndex={-1}>
            {title}
          </h2>
          <button type="button" className="stock-text-button" onClick={onClose}>
            Cerrar
          </button>
        </header>
        <div className="kp-sheet-body">{children}</div>
        {footer && <footer className="kp-sheet-foot">{footer}</footer>}
      </div>
    </div>
  );
}

/** Primary action that stays visible when disabled, with its reason inline. */
export function GatedButton({
  label,
  reason,
  busy,
  busyLabel,
  onClick,
  variant = "solid",
  type = "button",
}: {
  label: string;
  reason?: string;
  busy?: boolean;
  busyLabel?: string;
  onClick?: () => void;
  variant?: "solid" | "outline";
  type?: "button" | "submit";
}) {
  const disabled = Boolean(reason) || busy;
  const reasonId = reason ? `reason-${label.replace(/\W+/g, "-").toLowerCase()}` : undefined;
  return (
    <div className="kp-gated">
      <button
        type={type}
        className={`stock-button ${variant === "outline" ? "stock-button--outline" : ""} ${reason ? "kp-disabled" : ""}`}
        disabled={disabled}
        aria-describedby={reasonId}
        onClick={onClick}
      >
        {busy ? (busyLabel ?? "Guardando…") : label}
      </button>
      {reason && (
        <span id={reasonId} className="kp-gated-reason">
          {reason}
        </span>
      )}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  uncertain,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  htmlFor: string;
  uncertain?: boolean;
}) {
  return (
    <div className={`kp-field ${error ? "kp-field--error" : ""} ${uncertain ? "kp-field--uncertain" : ""}`}>
      <label htmlFor={htmlFor}>
        {label}
        {uncertain && <span className="kp-dudoso">¿dudoso?</span>}
      </label>
      {children}
      {hint && !error && <span className="kp-hint">{hint}</span>}
      {error && (
        <span className="kp-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export function newRequestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "req-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function sessionStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}
