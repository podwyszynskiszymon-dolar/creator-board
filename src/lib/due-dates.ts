/**
 * Due-date rules, shared by the due-date chip and the board filters, so
 * "overdue" means exactly the same thing everywhere. Pure functions only, so
 * the server can use them too (the React hook is in use-today.ts).
 */

/** Overdue = before today; due soon = today or within the next 2 days. */
export const DUE_SOON_DAYS = 2;

export type DueState = "overdue" | "soon" | "later";

/** "Today" (YYYY-MM-DD) in the viewer's own time zone. */
export function todayIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000);
}

export function dueState(dueIso: string, todayIsoValue: string): DueState {
  const days = daysBetween(todayIsoValue, dueIso);
  if (days < 0) return "overdue";
  if (days <= DUE_SOON_DAYS) return "soon";
  return "later";
}
