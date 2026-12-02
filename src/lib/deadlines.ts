import { dueState } from "@/lib/due-dates";

/**
 * The dashboard's Deadlines panel: which cards are overdue and which are due
 * soon, using the same rules as the due-date chips on cards (src/lib/due-dates.ts).
 * Pure, so it runs in the browser with the viewer's own "today".
 */

export type Dated = { dueDate: string };

export function splitDeadlines<T extends Dated>(cards: readonly T[], today: string): { overdue: T[]; soon: T[] } {
  const overdue: T[] = [];
  const soon: T[] = [];
  for (const card of cards) {
    const state = dueState(card.dueDate, today);
    if (state === "overdue") overdue.push(card);
    else if (state === "soon") soon.push(card);
  }
  // Earliest first within each group (the oldest overdue card is the most urgent).
  const byDate = (a: T, b: T) => a.dueDate.localeCompare(b.dueDate);
  return { overdue: overdue.sort(byDate), soon: soon.sort(byDate) };
}

/** The server fetches up to this many days ahead of its own (UTC) date, so no time zone misses a card. */
export const DEADLINE_FETCH_DAYS = 3;
