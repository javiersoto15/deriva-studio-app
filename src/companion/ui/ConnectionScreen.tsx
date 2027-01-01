import type { ReactNode } from "react";
import { StackedLogo } from "../../ui/StackedLogo";

const sans = "var(--font-bricolage, system-ui), system-ui, sans-serif";

/**
 * Full-screen "can't open" state. Inline styles and an inline logo only: it is
 * also rendered to native-shell/offline.html and shown before scripts load,
 * where no stylesheet, font or photo is available.
 */
export function ConnectionScreen({ title, body, action }: { title: string; body: string; action: ReactNode }) {
  return (
    <div
      style={{
        flex: 1,
        width: "100%",
        minHeight: "100vh",
        background: "#F6F0E6",
        color: "#241710",
        fontFamily: sans,
        display: "flex",
        justifyContent: "center"
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 520,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          padding:
            "calc(env(safe-area-inset-top, 0px) + 32px) 20px calc(env(safe-area-inset-bottom, 0px) + 24px)"
        }}
      >
        <StackedLogo height={84} />
        <h1 style={{ margin: "56px 0 10px", fontSize: 34, lineHeight: "37px", fontWeight: 800, letterSpacing: "-0.035em" }}>
          {title}
        </h1>
        <p style={{ margin: 0, fontSize: 17, lineHeight: "25px", color: "#5C4A3D" }}>{body}</p>
        <div style={{ marginTop: "auto", paddingTop: 32, display: "flex", flexDirection: "column", gap: 14 }}>
          <p style={{ margin: 0, fontSize: 15, lineHeight: "21px", color: "#5C4A3D" }}>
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
  background: "#241710",
  color: "#F6EADB",
  fontFamily: sans,
  fontSize: 16,
  lineHeight: "22px",
  fontWeight: 700,
  cursor: "pointer"
} as const;
