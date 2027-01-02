import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";

/** The side sheet the editor uses, for the queue dialogs. Gives focus back to what opened it. */
export function SideSheet({ title, busy, onClose, onSubmit, footer, children }: {
  title: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const id = useId();
  useEffect(() => {
    const node = dialog.current;
    opener.current ??= document.activeElement;
    if (node && !node.open) node.showModal();
    return () => {
      const from = opener.current;
      if (from instanceof HTMLElement && from.isConnected) from.focus();
    };
  }, []);
  return (
    <dialog ref={dialog} className="mb-sheet stock-shell" aria-labelledby={id} onClose={onClose} onCancel={(event) => busy && event.preventDefault()}>
      <form onSubmit={onSubmit} noValidate>
        <header>
          <h2 id={id}>{title}</h2>
          <button type="button" className="stock-text-button" disabled={busy} onClick={() => dialog.current?.close()}>Cerrar</button>
        </header>
        <div className="mb-sheet__body">{children}</div>
        <footer>{footer}</footer>
      </form>
    </dialog>
  );
}

/** A result line that takes focus when it changes, so the outcome is read out and never lost. */
export function Outcome({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (text) ref.current?.focus();
  }, [text]);
  return <p ref={ref} tabIndex={-1} role="status" className={text ? "mb-saved" : "stock-visually-hidden"}>{text}</p>;
}
