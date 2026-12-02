/**
 * Date maths for the board's Timeline view. Dates are "YYYY-MM-DD" strings
 * (a card's due date has no time or zone), so all maths is done in UTC days.
 */

const DAY_MS = 86_400_000;
/** The timeline never shows more than this many weeks; cards outside go to "Earlier" / "Later". */
export const MAX_TIMELINE_WEEKS = 12;
/** At least this many weeks, so a board with one due date still shows some room around it. */
const MIN_TIMELINE_WEEKS = 3;

function toTime(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

export function addDays(day: string, days: number): string {
  return new Date(toTime(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The Monday of the week a day falls in. */
export function mondayOf(day: string): string {
  const weekday = new Date(toTime(day)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

/**
 * The days the timeline shows: whole weeks (Monday to Sunday) from the week of
 * the earliest due date (or this week, whichever is earlier) to the week of
 * the latest one (or two weeks from now), at most MAX_TIMELINE_WEEKS.
 */
export function timelineDays(dueDates: string[], today: string): string[] {
  const sorted = [...dueDates].sort();
  const first = sorted[0] && sorted[0] < today ? sorted[0] : today;
  const lastDue = sorted.at(-1);
  const last = lastDue && lastDue > today ? lastDue : today;

  const start = mondayOf(first);
  const wanted = Math.floor((toTime(mondayOf(last)) - toTime(start)) / DAY_MS / 7) + 1;
  const weeks = Math.min(Math.max(wanted, MIN_TIMELINE_WEEKS), MAX_TIMELINE_WEEKS);
  return Array.from({ length: weeks * 7 }, (_, index) => addDays(start, index));
}

/** True on Mondays (where a new week starts in the grid). */
export function isMonday(day: string): boolean {
  return new Date(toTime(day)).getUTCDay() === 1;
}

/** "1 Dec" (or "1 gru"), in an Intl locale such as "en-GB" or "pl-PL". */
export function shortDate(day: string, intlLocale = "en-GB"): string {
  return new Date(toTime(day)).toLocaleDateString(intlLocale, { day: "numeric", month: "short", timeZone: "UTC" });
}

/** "Mon" (or "pon."), in an Intl locale. */
export function weekdayName(day: string, intlLocale = "en-GB"): string {
  return new Date(toTime(day)).toLocaleDateString(intlLocale, { weekday: "short", timeZone: "UTC" });
}
