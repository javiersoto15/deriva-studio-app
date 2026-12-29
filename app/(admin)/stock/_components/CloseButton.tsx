export function CloseButton({ onClose, disabled }: { onClose: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="stock-icon-button" onClick={onClose} disabled={disabled} aria-label="Cerrar">
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    </button>
  );
}
