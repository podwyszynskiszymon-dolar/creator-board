/**
 * Ordering helpers. Boards, columns and cards are sorted by a "position"
 * number. To move one item we give it a number between its new neighbours,
 * so only ONE row changes (one small, undoable change). Example: to put an
 * item between 1000 and 2000 it gets 1500.
 */

export const POSITION_STEP = 1000;

/** A position between two neighbours; either side may be missing (start or end of the list). */
export function positionBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return POSITION_STEP;
  if (before === undefined) return (after as number) - POSITION_STEP;
  if (after === undefined) return before + POSITION_STEP;
  return (before + after) / 2;
}

/**
 * Drag and drop: new position for an item dropped at `toIndex`, given the
 * positions of the OTHER items in the list (sorted ascending, the dragged item
 * already removed). Returns a value between its new neighbours.
 */
export function positionForIndex(otherPositions: readonly number[], toIndex: number): number {
  const index = Math.max(0, Math.min(toIndex, otherPositions.length));
  return positionBetween(otherPositions[index - 1], otherPositions[index]);
}

/**
 * New position for the item at `index` after moving it one place up or down
 * in `positions` (sorted ascending). Returns null if it is already at the edge.
 */
export function positionAfterMove(positions: readonly number[], index: number, direction: "up" | "down"): number | null {
  if (direction === "up") {
    if (index <= 0) return null;
    return positionBetween(positions[index - 2], positions[index - 1]);
  }
  if (index >= positions.length - 1) return null;
  return positionBetween(positions[index + 1], positions[index + 2]);
}

/**
 * Smallest gap we still split. Positions are 64-bit floating point numbers:
 * halving a gap of 1000 about 50 times would run out of precision, so we
 * renumber the list long before that.
 */
export const MIN_POSITION_GAP = 1e-6;

/** True when the two neighbours at `toIndex` are too close to put a card between them. */
export function tooCloseToInsert(otherPositions: readonly number[], toIndex: number): boolean {
  const index = Math.max(0, Math.min(toIndex, otherPositions.length));
  const before = otherPositions[index - 1];
  const after = otherPositions[index];
  return before !== undefined && after !== undefined && after - before < MIN_POSITION_GAP;
}
