import "server-only";

import { containsPattern } from "@/lib/board-filters";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";
import { photoFilesOfBoard, removePhotoFiles, signedUrls } from "./attachments";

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

/*
 * "Delete all" in the Archive. It removes only what the signed-in person OWNS:
 * their archived boards (with everything on them) and their archived cards that
 * are not on one of those boards. Archived cards on boards someone else owns are
 * shown in the archive (sharing) but are the owner's to delete, so they stay.
 * The database function delete_all_archived (migration 26) makes the same choice
 * on its own; these lists are only for the confirm dialog and the photo files.
 */

export type MyArchived = { boardIds: string[]; cardIds: string[] };

export async function myArchived(db: Db, userId: string): Promise<Result<MyArchived>> {
  const [boards, cards] = await Promise.all([
    db.from("boards").select("id").eq("user_id", userId).not("archived_at", "is", null),
    db.from("cards").select("id, board_id").eq("user_id", userId).not("archived_at", "is", null),
  ]);
  if (boards.error) return { ok: false, error: friendlyDbError(boards.error) };
  if (cards.error) return { ok: false, error: friendlyDbError(cards.error) };
  const boardIds = boards.data.map((board) => board.id);
  const onArchivedBoard = new Set(boardIds);
  // Cards on an archived board go with their board, so they are not counted twice.
  const cardIds = cards.data
    .filter((card) => !card.board_id || !onArchivedBoard.has(card.board_id))
    .map((card) => card.id);
  return { ok: true, data: { boardIds, cardIds } };
}

const ID_BATCH = 100; // keeps each request URL short

async function photoFilesOfCards(db: Db, cardIds: string[]): Promise<string[]> {
  const paths: string[] = [];
  for (let start = 0; start < cardIds.length; start += ID_BATCH) {
    const { data } = await db
      .from("card_attachments")
      .select("path, thumb_path")
      .in("card_id", cardIds.slice(start, start + ID_BATCH));
    for (const file of data ?? []) paths.push(...(file.thumb_path ? [file.path, file.thumb_path] : [file.path]));
  }
  return paths;
}

export type DeletedCounts = { boards: number; cards: number };

/**
 * Deletes everything the person owns in the archive, for good, in one database
 * step (all or nothing). Same order as the single delete: collect the file
 * paths, delete in the database, then remove the files.
 */
export async function deleteAllArchived(db: Db, userId: string): Promise<Result<DeletedCounts>> {
  const mine = await myArchived(db, userId);
  if (!mine.ok) return mine;
  const files = (
    await Promise.all([
      photoFilesOfCards(db, mine.data.cardIds),
      ...mine.data.boardIds.map((id) => photoFilesOfBoard(db, id)),
    ])
  ).flat();

  const { data, error } = await db.rpc("delete_all_archived");
  if (error) return { ok: false, error: friendlyDbError(error) };
  await removePhotoFiles(db, files);

  const counts = data[0];
  return { ok: true, data: { boards: counts?.deleted_boards ?? 0, cards: counts?.deleted_cards ?? 0 } };
}
