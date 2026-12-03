import { formatEstimate } from "@/lib/estimate";

/**
 * Time tracking: small pure helpers shared by the card panel, the tiles, the
 * sidebar timer, exports and Claude's get_card, so every place counts the same way.
 */

/** One entry as stored: a running timer has no end yet. */
export type TimeSpan = { startedAt: string; endedAt: string | null };

/** Whole seconds between two moments (never negative). */
export function elapsedSeconds(startedAt: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
}

/** A stopped entry's length in whole minutes (rounded); 0 while it runs. */
export function entryMinutes(entry: TimeSpan): number {
  if (entry.endedAt === null) return 0;
  return Math.round((Date.parse(entry.endedAt) - Date.parse(entry.startedAt)) / 60_000);
}

/** All stopped entries together, in minutes (rounded once, at the end). */
export function totalTracked(entries: TimeSpan[]): number {
  const ms = entries.reduce(
    (sum, entry) => (entry.endedAt === null ? sum : sum + Date.parse(entry.endedAt) - Date.parse(entry.startedAt)),
    0,
  );
  return Math.round(ms / 60_000);
}

/** A running clock: 65 -> "1:05", 3909 -> "1:05:09". */
export function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Tracked time as "1h 30m" ("0m" when nothing yet). */
export function formatTracked(minutes: number): string {
  return formatEstimate(Math.max(0, minutes));
}
