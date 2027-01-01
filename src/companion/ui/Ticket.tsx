import type { ReactNode } from "react";

/** The one code object of the app: white field for the QR, a tear line, and a stub. */
export function Ticket({ code, tear, children }: { code: ReactNode; /** Replaces the dashed line, such as a live countdown. */ tear?: ReactNode; children: ReactNode }) {
  return (
    <div className="c-ticket">
      <div className="c-ticket__code">{code}</div>
      <div className="c-ticket__tear">{tear}</div>
      <div className="c-ticket__stub">{children}</div>
    </div>
  );
}
