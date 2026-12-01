/**
 * Card time estimates: stored as whole minutes, shown and typed as "1h 30m".
 * Pure functions, shared by the card panel, the tiles, the List view and
 * (later) Claude's MCP tools, so every place reads "1h 30m" the same way.
 */

/** 999 hours. The database has the same limit (migration 14). */
export const MAX_ESTIMATE_MINUTES = 999 * 60;

export type EstimateParse = { ok: true; minutes: number | null } | { ok: false; error: string };

// Hours (whole or decimal, "1.5" or "1,5") and/or minutes, each with a unit:
// "2h", "45m", "1h 30m", "1h30m", "2 hours", "45 min", "1.5h".
const ESTIMATE_PATTERN =
  /^(?:(\d{1,3}(?:[.,]\d{1,2})?)\s*h(?:ours?|rs?)?)?\s*(?:(\d{1,5})\s*m(?:in(?:utes?|s)?)?)?$/i;

/**
 * Reads what the user typed. Empty means "no estimate". A number without a unit
 * is refused rather than guessed ("2" could mean 2 hours or 2 minutes).
 */
export function parseEstimate(input: string): EstimateParse {
  const text = input.trim();
  if (text === "") return { ok: true, minutes: null };

  const match = ESTIMATE_PATTERN.exec(text);
  const [, hours, minutes] = match ?? [];
  if (!match || (hours === undefined && minutes === undefined)) {
    return { ok: false, error: "Use hours and minutes, for example 2h, 45m or 1h 30m." };
  }

  const total = Math.round(Number((hours ?? "0").replace(",", ".")) * 60) + Number(minutes ?? "0");
  if (total < 1) return { ok: false, error: "An estimate must be at least 1 minute." };
  if (total > MAX_ESTIMATE_MINUTES) return { ok: false, error: "An estimate can be at most 999 hours." };
  return { ok: true, minutes: total };
}

/** 90 -> "1h 30m", 45 -> "45m", 120 -> "2h". */
export function formatEstimate(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** The sum of the estimates that are set, or null when none is. */
export function totalEstimate(cards: { estimateMinutes: number | null }[]): number | null {
  const set = cards.flatMap((card) => (card.estimateMinutes === null ? [] : [card.estimateMinutes]));
  return set.length === 0 ? null : set.reduce((sum, minutes) => sum + minutes, 0);
}
