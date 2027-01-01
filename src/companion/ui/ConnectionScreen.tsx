import type { ReactNode } from "react";
import { StackedLogo } from "../../ui/StackedLogo";

const sans = "var(--font-bricolage, system-ui), system-ui, sans-serif";

/**
 * Full-screen "can't open" state. Inline styles and an inline logo only: it is
 * also rendered to native-shell/offline.html and shown before scripts load,
 * where no stylesheet, font or photo is available.
 */
export function ConnectionScreen({ title, body, action }: { title: string; body: string; action: ReactNode }) {
  const column = { width: "100%", maxWidth: 560, margin: "0 auto", boxSizing: "border-box" } as const;
  return (
    <div
      style={{
        flex: 1,
        width: "100%",
        minHeight: "100vh",
        background: "#2A1B13",
        color: "#F6EADB",
        fontFamily: sans,
        display: "flex",
        flexDirection: "column"
      }}
    >
      <div style={{ ...column, flex: 1, display: "flex", flexDirection: "column", padding: "calc(env(safe-area-inset-top, 0px) + 32px) 20px 48px" }}>
        <StackedLogo height={84} onDark />
        <h1 style={{ margin: "auto 0 0", paddingTop: 40, fontSize: 36, lineHeight: "38px", fontWeight: 800, letterSpacing: "-0.035em" }}>
          {title}
        </h1>
      </div>
      <div style={{ marginTop: -28, borderRadius: "28px 28px 0 0", background: "#F6F0E6", color: "#241710", boxShadow: "0 -10px 30px rgba(28,17,11,.18)" }}>
        <div style={{ ...column, padding: "24px 20px calc(env(safe-area-inset-bottom, 0px) + 24px)" }}>
          <p style={{ margin: "0 0 12px", fontSize: 16, lineHeight: "24px" }}>{body}</p>
          <p style={{ margin: "0 0 20px", fontSize: 15, lineHeight: "21px", color: "#5C4A3D" }}>
            Estamos en Magnere 1570, Local 105, Providencia.
          </p>
          {action}
        </div>
      </div>
    </div>
  );
}

export const connectionButtonStyle = {
  width: "100%",
  minHeight: 52,
  border: 0,
  borderRadius: 99,
  background: "#5E230F",
  color: "#F6EADB",
  fontFamily: sans,
  fontSize: 16,
  lineHeight: "22px",
  fontWeight: 700,
  cursor: "pointer"
} as const;
