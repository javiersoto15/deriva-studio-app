import type { CSSProperties } from "react";
import { colors } from "../design/tokens";

// Shared by PhoneAddSheet and EmailAddSheet.

export const ghostLinkStyle: CSSProperties = {
  background: "transparent",
  border: "none",
  margin: "-10px -8px",
  fontFamily: "var(--font-tracked), 'Poppins', sans-serif",
  fontWeight: 600,
  fontSize: 10,
  letterSpacing: "0.22em",
  textTransform: "uppercase",
  color: colors.inkMuted,
  cursor: "pointer",
  textDecoration: "underline",
  textUnderlineOffset: 3,
  alignSelf: "center"
};

export function PosterHead({ lead, accent }: { lead: string; accent: string }) {
  return (
    <h2 style={{ margin: 0, fontFamily: "var(--font-display), serif", letterSpacing: "-0.025em" }}>
      <span style={{ display: "block", fontStyle: "italic", fontWeight: 300, fontSize: 44, lineHeight: "44px", color: colors.ink900 }}>
        {lead}
      </span>
      <span style={{ display: "block", fontStyle: "italic", fontWeight: 500, fontSize: 44, lineHeight: "48px", color: colors.green }}>
        {accent}
      </span>
    </h2>
  );
}
