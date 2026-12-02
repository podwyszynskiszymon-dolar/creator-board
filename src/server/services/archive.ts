import "server-only";

import { containsPattern } from "@/lib/board-filters";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";
import { signedUrls } from "./attachments";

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
  board: { id: string; name: string; color: string; icon: string } | null;
  columnName: string | null;
  /** Short-lived link to the small version of the first photo, or null. */
  coverUrl: string | null;
};

export type ArchiveContents = { boards: ArchivedBoard[]; cards: ArchivedCard[] };

/**
 * Everything in the archive, most recently archived first.
 * Cards of an archived board are not listed one by one: they come back with the board.
 * `query` (optional, already trimmed) keeps only boards and cards whose name or title contains it.
 */
export async function listArchived(db: Db, query = ""): Promise<Result<ArchiveContents>> {
  let boardsQuery = db
    .from("boards")
    .select("id, name, color, icon, archived_at, cards(count)")
    .not("archived_at", "is", null)
    .order("archived_at", { ascending: false });
  let cardsQuery = db
    .from("cards")
    .select("id, title, archived_at, boards(id, name, color, icon, archived_at), board_columns(name), card_attachments(thumb_path, position)")
    .not("archived_at", "is", null)
    .order("archived_at", { ascending: false })
    .eq("card_attachments.kind", "image")
    .order("position", { referencedTable: "card_attachments", ascending: true });
  if (query) {
    // containsPattern escapes % and _, so they are searched for literally.
    boardsQuery = boardsQuery.ilike("name", containsPattern(query));
    cardsQuery = cardsQuery.ilike("title", containsPattern(query));
  }
  const [boards, cards] = await Promise.all([boardsQuery, cardsQuery]);
  if (boards.error) return { ok: false, error: friendlyDbError(boards.error) };
  if (cards.error) return { ok: false, error: friendlyDbError(cards.error) };

  const covers = await signedUrls(
    db,
    cards.data.flatMap((card) => card.card_attachments.slice(0, 1).flatMap((photo) => (photo.thumb_path ? [photo.thumb_path] : []))),
  );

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
                board: card.boards
                  ? { id: card.boards.id, name: card.boards.name, color: card.boards.color, icon: card.boards.icon }
                  : null,
                columnName: card.board_columns?.name ?? null,
                coverUrl: covers.get(card.card_attachments[0]?.thumb_path ?? "") ?? null,
              },
            ]
          : [],
      ),
    },
  };
}
