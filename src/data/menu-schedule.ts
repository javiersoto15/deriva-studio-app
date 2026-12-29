// Day-of-week schedule for the landing menu. Fri/Sat run the full menu
// (Fondos, combined "Desayunos y Once" header). Mon-Thu run a tighter menu
// (no Fondos, separate Desayunos + Onces sections). Sunday the shop is
// closed — we still render the weekday menu so customers can plan ahead,
// but add a "cerrado hoy" banner via `isClosedToday`.

export type Schedule = "weekday" | "weekend";

const CHILE_TZ = "America/Santiago";

function chileWeekday(now: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: CHILE_TZ,
    weekday: "short"
  }).format(now);
}

export function getCurrentSchedule(now: Date): Schedule {
  // Get the weekday as it is right now in Santiago, regardless of server TZ.
  const weekday = chileWeekday(now);
  return weekday === "Fri" || weekday === "Sat" ? "weekend" : "weekday";
}

// True if the shop is closed on the current Chilean calendar day. Today
// only Sunday is closed; extend here if other days (holidays, vacations)
// are added.
export function isClosedToday(now: Date): boolean {
  return chileWeekday(now) === "Sun";
}

// Used by section/item filters: true if the entry should render today.
// `entrySchedules` undefined = "always show".
export function matchesSchedule(
  current: Schedule,
  entrySchedules: readonly Schedule[] | undefined
): boolean {
  if (!entrySchedules || entrySchedules.length === 0) return true;
  return entrySchedules.includes(current);
}
