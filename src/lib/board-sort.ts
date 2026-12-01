import type { Priority } from "@/lib/schemas/cards";

/**
 * Sorting for the List view, kept in the address like the filters:
 * ?sort=due&dir=desc. No sort = board order (column by column, top to bottom).
 */

export const SORT_KEYS = ["board", "title", "column", "priority", "due", "estimate", "checklist"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = "asc" | "desc";
export type BoardSort = { key: SortKey; dir: SortDir };

export const DEFAULT_SORT: BoardSort = { key: "board", dir: "asc" };

export function parseBoardSort(params: URLSearchParams): BoardSort {
  const key = params.get("sort");
  const known = (SORT_KEYS as readonly string[]).includes(key ?? "");
  if (!known || key === "board") return DEFAULT_SORT;
  return { key: key as SortKey, dir: params.get("dir") === "desc" ? "desc" : "asc" };
}

/** A copy of `params` with the sort set (the default sort removes the keys). */
export function withSort(params: URLSearchParams, sort: BoardSort): URLSearchParams {
  const next = new URLSearchParams(params);
  if (sort.key === "board") {
    next.delete("sort");
    next.delete("dir");
  } else {
    next.set("sort", sort.key);
    next.set("dir", sort.dir);
  }
  return next;
}

/** Clicking a column header: first ascending, then descending, then back to board order. */
export function nextSort(current: BoardSort, key: SortKey): BoardSort {
  if (current.key !== key) return { key, dir: "asc" };
  if (current.dir === "asc") return { key, dir: "desc" };
  return DEFAULT_SORT;
}

type SortableCard = {
  title: string;
  columnId: string | null;
  priority: Priority;
  dueDate: string | null;
  estimateMinutes: number | null;
  checklistDone: number;
  checklistTotal: number;
};

const PRIORITY_RANK: Record<Priority, number> = { none: 0, low: 1, medium: 2, high: 3 };

/**
 * Sorted copy of `cards`. `cards` must come in board order within each column
 * (as the server sends them) and `columnIds` in column order. Ties keep board
 * order. Cards without a due date, estimate or checklist always go last, whichever direction.
 */
export function sortCards<T extends SortableCard>(cards: readonly T[], sort: BoardSort, columnIds: readonly string[]): T[] {
  const columnIndex = new Map(columnIds.map((id, index) => [id, index]));
  const boardIndex = new Map(cards.map((card, index) => [card, index]));
  const byBoard = (a: T, b: T) =>
    (columnIndex.get(a.columnId ?? "") ?? 0) - (columnIndex.get(b.columnId ?? "") ?? 0) ||
    (boardIndex.get(a) ?? 0) - (boardIndex.get(b) ?? 0);
  const flip = sort.dir === "desc" ? -1 : 1;

  /** Compares two optional values; a missing one always sorts last. */
  const lastIfMissing = (a: number | string | null, b: number | string | null) => {
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
    return (a < b ? -1 : a > b ? 1 : 0) * flip;
  };
  const progress = (card: T) => (card.checklistTotal === 0 ? null : card.checklistDone / card.checklistTotal);

  const compare: (a: T, b: T) => number = {
    board: () => 0,
    title: (a: T, b: T) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) * flip,
    column: (a: T, b: T) => ((columnIndex.get(a.columnId ?? "") ?? 0) - (columnIndex.get(b.columnId ?? "") ?? 0)) * flip,
    priority: (a: T, b: T) => (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) * flip,
    due: (a: T, b: T) => lastIfMissing(a.dueDate, b.dueDate),
    estimate: (a: T, b: T) => lastIfMissing(a.estimateMinutes, b.estimateMinutes),
    checklist: (a: T, b: T) => lastIfMissing(progress(a), progress(b)),
  }[sort.key];

  return [...cards].sort((a, b) => compare(a, b) || byBoard(a, b));
}
