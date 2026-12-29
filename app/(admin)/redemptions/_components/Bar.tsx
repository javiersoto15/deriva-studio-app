import { signOutStaffMatchUp } from "../../../../src/server/staff-match-up";

export function Bar({ label = "Barra · Canje", unlocked }: { label?: string; unlocked?: boolean }) {
  return (
    <header className="redeem-bar">
      <span className="redeem-bar__brand">
        <span className="redeem-bar__diamond" aria-hidden="true" />
        {label}
      </span>
      {unlocked && (
        // Server-action form: submitting deletes the cookie and Next
        // re-renders the route back to the unlock screen. No client JS.
        <form action={signOutStaffMatchUp}>
          <button type="submit" className="redeem-bar__signout">
            Cerrar sesión
          </button>
        </form>
      )}
    </header>
  );
}
