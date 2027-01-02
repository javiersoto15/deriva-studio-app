"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { CloseGlyph } from "../companion/ui/Glyphs";

export type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Primary action and its alternative, pinned under the content. */
  footer?: ReactNode;
};

const FOCUSABLE = 'input:not([disabled]), textarea, button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Bottom sheet over the current screen. Backdrop and Escape close it. */
export function Sheet({ open, onClose, title, children, footer }: SheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const t = useTranslations("common");
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close.current();
      if (event.key !== "Tab" || !sheetRef.current) return;
      const items = [...sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      opener?.focus({ preventScroll: true });
    };
  }, [open]);

  // Each step of a flow has its own title: move to its field, or to the title.
  useEffect(() => {
    if (!open) return;
    const node = sheetRef.current;
    (node?.querySelector<HTMLElement>("input:not([disabled]):not([readonly])") ??
      node?.querySelector<HTMLElement>("[data-focus-target]"))?.focus({ preventScroll: true });
  }, [open, title]);

  if (!open) return null;

  // Beside the screen, not inside it: the screen sits below the tab bar, which
  // would cover the last button.
  return createPortal(
    <div role="presentation" className="c-sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="c-sheet"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="c-sheet__head">
          <h2 id={titleId} className="c-h2" tabIndex={-1} data-focus-target>{title}</h2>
          <button type="button" className="c-close" aria-label={t("close")} onClick={onClose}><CloseGlyph /></button>
        </div>
        <div className="c-sheet__body">{children}</div>
        {footer ? <div className="c-sheet__foot">{footer}</div> : null}
      </div>
    </div>,
    document.querySelector(".cmp") ?? document.body
  );
}
