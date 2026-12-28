/**
 * Numbers for the Dashboard's Overview charts. Pure functions (no database, no
 * React), so they are easy to unit-test and run in the browser with the
 * viewer's own "today".
 */

/** Cards in each board's LAST column count as done (the same rule as the Boards panel). */
export function doneVsOpen(boards: readonly { columns: readonly { cardCount: number }[] }[]): {
  done: number;
  open: number;
} {
  let done = 0;
  let open = 0;
  for (const board of boards) {
    board.columns.forEach((column, index) => {
      if (index === board.columns.length - 1) done += column.cardCount;
      else open += column.cardCount;
    });
  }
  return { done, open };
}

/** One bar of "Due this week": overdue first, then today and the next 6 days. */
export type DueBar = { key: "overdue" } | { key: "day"; date: string };
export type DueBarCount = DueBar & { count: number };

/** How many days the chart shows, today included. */
export const DUE_WEEK_DAYS = 7;

/** "2026-12-07" + 1 = "2026-12-08" (calendar dates as text; no time zone involved). */
export function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Sorts due dates into the chart's bars. `today` is the viewer's local date
 * (YYYY-MM-DD). Dates after the week are ignored (the server may send a day
 * extra, to cover every time zone).
 */
export function dueThisWeek(dueDates: readonly string[], today: string): DueBarCount[] {
  const days = Array.from({ length: DUE_WEEK_DAYS }, (_, index) => addDays(today, index));
  const counts = new Map<string, number>(days.map((day) => [day, 0]));
  let overdue = 0;
  for (const date of dueDates) {
    if (date < today) overdue += 1;
    else if (counts.has(date)) counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  return [
    { key: "overdue", count: overdue },
    ...days.map((date) => ({ key: "day" as const, date, count: counts.get(date) ?? 0 })),
  ];
}
