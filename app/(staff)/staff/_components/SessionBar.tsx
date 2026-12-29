import { roleLabel } from "../../../../src/staff/attendance";

/** Names whose punches this device records. The sign-in email stands in until the server answers. */
export function SessionBar({
  attendance,
  email,
  onLeave
}: {
  attendance: { name: string; role: string } | null;
  email: string;
  onLeave: () => void;
}) {
  const who = attendance?.name.trim() || email;
  const role = attendance && roleLabel(attendance.role);
  return (
    <header className="stock-bar staff-bar">
      <div className="stock-bar__brand">
        <span className="stock-bar__diamond" aria-hidden="true" />
        <span className="staff-bar__title">Staff · Jornada</span>
      </div>
      <p className="staff-bar__who">
        {who && <strong>{who}</strong>} <span>{role ? `Tu sesión · ${role}` : "Tu sesión"}</span>
      </p>
      <button type="button" className="stock-text-button" onClick={onLeave}>
        Salir
      </button>
    </header>
  );
}
