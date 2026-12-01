import "server-only";

import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/** An archived board, as the Archive page shows it. */
export type ArchivedBoard = {
  id: string;
  name: string;
  color: string;
  icon: string;
  archivedAt: string;
  cardCount: number;
};

/** An archived card on an active board or in the inbox. */
export type ArchivedCard = {
  id: string;
  title: string;
  archivedAt: string;
  /** null = the card was in the inbox. */
  boardName: string | null;
  columnName: string | null;
};

export type ArchiveContents = { boards: ArchivedBoard[]; cards: ArchivedCard[] };

/**
 * Everything in the archive, most recently archived first.
 * Cards of an archived board are not listed one by one: they come back with the board.
 */
export async function listArchived(db: Db): Promise<Result<ArchiveContents>> {
  const [boards, cards] = await Promise.all([
    db
      .from("boards")
      .select("id, name, color, icon, archived_at, cards(count)")
      .not("archived_at", "is", null)
      .order("archived_at", { ascending: false }),
    db
      .from("cards")
      .select("id, title, archived_at, boards(name, archived_at), board_columns(name)")
      .not("archived_at", "is", null)
      .order("archived_at", { ascending: false }),
  ]);
  if (boards.error) return { ok: false, error: friendlyDbError(boards.error) };
  if (cards.error) return { ok: false, error: friendlyDbError(cards.error) };

  return {
    ok: true,
    data: {
      boards: boards.data.flatMap((board) =>
        board.archived_at
          ? [
              {
                id: board.id,
                name: board.name,
                color: board.color,
                icon: board.icon,
                archivedAt: board.archived_at,
                cardCount: board.cards[0]?.count ?? 0,
              },
            ]
          : [],
      ),
      cards: cards.data.flatMap((card) =>
        card.archived_at && !card.boards?.archived_at
          ? [
              {
                id: card.id,
                title: card.title,
                archivedAt: card.archived_at,
                boardName: card.boards?.name ?? null,
                columnName: card.board_columns?.name ?? null,
              },
            ]
          : [],
      ),
    },
  };
}
