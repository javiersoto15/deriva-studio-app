const TIME_ZONE = "America/Santiago";

/** YYYY-MM-DD for the calendar date in Santiago, regardless of device timezone. */
export function santiagoDay(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

/** Monday to Friday in Santiago. */
export function isSantiagoWeekday(date: Date): boolean {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "short"
  }).format(date);
  return weekday !== "Sat" && weekday !== "Sun";
}
