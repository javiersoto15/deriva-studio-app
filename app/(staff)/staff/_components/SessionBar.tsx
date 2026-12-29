import { roleLabel } from "../../../../src/staff/attendance";

function initials(who: string): string {
  const words = who.includes("@") ? [who] : who.split(/\s+/);
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase("es-CL");
}

/** Says whose punches this device is recording. The sign-in email stands in until the server answers. */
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
        <span>Staff · Jornada</span>
      </div>
      {who && (
        <span className="staff-bar__initials" aria-hidden="true">
          {initials(who)}
        </span>
      )}
      <p className="staff-bar__who">
        {who && <strong>{who}</strong>} <span>{role ? `Tu sesión · ${role}` : "Tu sesión"}</span>
      </p>
      <button type="button" className="stock-text-button staff-bar__leave" onClick={onLeave}>
        Salir
      </button>
    </header>
  );
}
