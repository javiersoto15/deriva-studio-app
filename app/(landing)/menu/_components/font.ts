import { Bricolage_Grotesque } from "next/font/google";

// Carta A's display + body face. Scoped to /menu so the rest of the site keeps
// its own type system and doesn't pay for this font.
export const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap"
});
