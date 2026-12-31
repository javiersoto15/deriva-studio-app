import type { CSSProperties } from "react";
import { colors } from "../design/tokens";

// Full-width call to action and error note shared by the signup and
// verify-email pages.

export function ArrowRight() {
  return (
    <svg width="20" height="14" viewBox="0 0 22 14" fill="none" aria-hidden>
      <path
        d="M1 7 H 20 M 14 1 L 20 7 L 14 13"
        stroke={colors.beige100}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function ctaStyle(enabled: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 18,
    padding: "0 24px",
    width: "100%",
    height: 56,
    backgroundColor: colors.brown700,
    color: colors.beige100,
    border: "none",
    borderRadius: 999,
    boxShadow: "4px 5px 0 rgba(94, 35, 15, 0.2)",
    opacity: enabled ? 1 : 0.5,
    cursor: enabled ? "pointer" : "not-allowed",
    fontFamily: "var(--font-tracked), 'Poppins', sans-serif",
    fontWeight: 600,
    fontSize: 12,
    letterSpacing: "0.22em",
    textTransform: "uppercase"
  };
}

export const errorStyle: CSSProperties = {
  padding: "10px 14px",
  borderLeft: `2px solid ${colors.brown700}`,
  backgroundColor: "rgba(94, 35, 15, 0.04)",
  fontFamily: "var(--font-display), serif",
  fontStyle: "italic",
  fontSize: 14,
  color: colors.brown900
};
