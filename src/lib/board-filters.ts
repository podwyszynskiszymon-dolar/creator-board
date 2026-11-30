import { dueState } from "@/lib/due-dates";
import { idSchema } from "@/lib/schemas/boards";
import { PRIORITIES, type Priority } from "@/lib/schemas/cards";

/**
 * Board search and filters, kept in the address so a reload or a shared link
 * shows the same view: ?q=boss&priority=high,medium&tag=<id>&blocked=1&due=overdue
 *
 * The address is user input, so it is read leniently: unknown or broken values
 * are simply ignored (a bad link shows the whole board, never an error).
 * Between kinds of filter: AND. Several values of one kind: OR.
 */

export const DUE_FILTERS = ["overdue", "soon", "none"] as const;
export type DueFilter = (typeof DUE_FILTERS)[number];

export const MAX_QUERY_LENGTH = 100;
const MAX_TAGS = 30;

export type BoardFilters = {
  q: string;
  priorities: Priority[];
  tagIds: string[];
  blocked: boolean;
  due: DueFilter[];
};

export const NO_FILTERS: BoardFilters = { q: "", priorities: [], tagIds: [], blocked: false, due: [] };

/** The address keys this module owns (everything else, e.g. ?card=, is left alone). */
const KEYS = { q: "q", priorities: "priority", tagIds: "tag", blocked: "blocked", due: "due" } as const;

/** Comma-separated values, cleaned: trimmed, no blanks, no duplicates. */
function listOf(params: URLSearchParams, key: string): string[] {
  const values = (params.get(key) ?? "").split(",").map((value) => value.trim());
  return [...new Set(values.filter(Boolean))];
}

function isOneOf<T extends string>(options: readonly T[]) {
  return (value: string): value is T => (options as readonly string[]).includes(value);
}

export function parseBoardFilters(params: URLSearchParams): BoardFilters {
  return {
    q: (params.get(KEYS.q) ?? "").trim().slice(0, MAX_QUERY_LENGTH),
    priorities: listOf(params, KEYS.priorities).filter(isOneOf(PRIORITIES)),
    tagIds: listOf(params, KEYS.tagIds)
      .filter((id) => idSchema.safeParse(id).success)
      .slice(0, MAX_TAGS),
    blocked: params.get(KEYS.blocked) === "1",
    due: listOf(params, KEYS.due).filter(isOneOf(DUE_FILTERS)),
  };
}

/** Next.js gives a page its search params as an object; this turns them into URLSearchParams. */
export function toSearchParams(record: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(record)) {
    // A key given twice (?q=a&q=b): the first one counts, like URLSearchParams.get.
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  return params;
}

/** A copy of `params` with the filter keys set from `filters` (empty ones removed). */
export function withFilters(params: URLSearchParams, filters: BoardFilters): URLSearchParams {
  const next = new URLSearchParams(params);
  const set = (key: string, value: string) => (value ? next.set(key, value) : next.delete(key));
  set(KEYS.q, filters.q.trim());
  set(KEYS.priorities, filters.priorities.join(","));
  set(KEYS.tagIds, filters.tagIds.join(","));
  set(KEYS.blocked, filters.blocked ? "1" : "");
  set(KEYS.due, filters.due.join(","));
  return next;
}

export function isFiltering(filters: BoardFilters): boolean {
  return (
    filters.q !== "" ||
    filters.priorities.length > 0 ||
    filters.tagIds.length > 0 ||
    filters.blocked ||
    filters.due.length > 0
  );
}

type FilterableCard = { id: string; priority: Priority; tagIds: string[]; blocked: boolean; dueDate: string | null };

/**
 * Does a card pass the filters? `textMatches` = ids found by the text search
 * on the server (null when there is no search text). `today` is null on the
 * server (time zone unknown); the due filter then waits for the browser.
 */
export function matchesFilters(
  card: FilterableCard,
  filters: BoardFilters,
  textMatches: ReadonlySet<string> | null,
  today: string | null,
): boolean {
  if (textMatches && !textMatches.has(card.id)) return false;
  if (filters.priorities.length > 0 && !filters.priorities.includes(card.priority)) return false;
  if (filters.tagIds.length > 0 && !card.tagIds.some((id) => filters.tagIds.includes(id))) return false;
  if (filters.blocked && !card.blocked) return false;
  if (filters.due.length > 0 && today !== null) {
    const state = card.dueDate === null ? "none" : dueState(card.dueDate, today);
    if (!filters.due.some((wanted) => wanted === state)) return false;
  }
  return true;
}

/**
 * Turns search text into an ILIKE "contains" pattern. %, _ and \ are escaped
 * so they are matched literally instead of acting as wildcards.
 * (Through Supabase's REST API a * also means "anything"; that is harmless.)
 */
export function containsPattern(text: string): string {
  const escaped = text.replace(/[\\%_]/g, (char) => "\\" + char);
  return `%${escaped}%`;
}
