/** The ways to look at a board, kept in the address as ?view= (Board is the default and has no parameter). */
export const BOARD_VIEWS = ["board", "list", "table", "timeline"] as const;
export type BoardView = (typeof BOARD_VIEWS)[number];

export function parseBoardView(value: unknown): BoardView {
  return value === "list" || value === "table" || value === "timeline" ? value : "board";
}
