/**
 * The board's layout while dragging: for every column, its card ids in order.
 * Plain data and pure functions (no React), so the rules are easy to test.
 */

export type Layout = Record<string, string[]>;

/** Groups cards by column, keeping their order; every column gets a list (empty ones too). */
export function layoutOf(columnIds: readonly string[], cards: readonly { id: string; columnId: string | null }[]): Layout {
  const layout: Layout = Object.fromEntries(columnIds.map((id) => [id, []]));
  for (const card of cards) {
    if (card.columnId && layout[card.columnId]) layout[card.columnId]?.push(card.id);
  }
  return layout;
}

/**
 * The board's "done" column: the last one. Columns have no done flag in the
 * database, so this is the same rule the Dashboard uses for its progress.
 */
export function doneColumnId(columnIds: readonly string[]): string | undefined {
  return columnIds.at(-1);
}

/** The column a card is in, or undefined. */
export function columnOf(layout: Layout, cardId: string): string | undefined {
  return Object.keys(layout).find((columnId) => layout[columnId]?.includes(cardId));
}

/**
 * Moves a card to `toIndex` in `toColumn` (same or another column) and returns
 * a NEW layout; the old one is not changed. `toIndex` is counted in the target
 * list as it was before the move, so within one column this matches
 * "drop it where that other card was".
 */
export function moveCardInLayout(layout: Layout, cardId: string, toColumn: string, toIndex: number): Layout {
  const fromColumn = columnOf(layout, cardId);
  const target = layout[toColumn];
  if (!fromColumn || !target) return layout;

  const next: Layout = { ...layout, [fromColumn]: (layout[fromColumn] ?? []).filter((id) => id !== cardId) };
  const list = [...(next[toColumn] ?? [])];
  list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, cardId);
  next[toColumn] = list;
  return next;
}
