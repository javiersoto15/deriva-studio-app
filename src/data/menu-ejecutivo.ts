// "HOY · MIÉ 20 MAY" derived from the request date in Chilean time, so the
// label rotates on its own without an edit when the day changes.
export function getMenuEjecutivoDateLabel(now: Date): string {
  const fmt = new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    weekday: "short",
    day: "numeric",
    month: "short"
  });
  const parts = fmt.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  // Spanish abbreviations come out with a trailing period (mié., mar.).
  // Strip it; we want a clean two-or-three-letter token in caps.
  const weekday = get("weekday").replace(/\.$/, "").toUpperCase();
  const day = get("day");
  const month = get("month").replace(/\.$/, "").toUpperCase();
  return `HOY · ${weekday} ${day} ${month}`;
}
