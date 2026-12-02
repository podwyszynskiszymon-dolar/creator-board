import "server-only";

import { STORAGE_CAP_BYTES } from "@/lib/schemas/cards";
import { friendlyDbError, type Result } from "@/server/errors";

import { storageUsed } from "./attachments";
import type { Db } from "./boards";

/** The limits the database enforces (migrations 03 and 20), shown on Settings -> Account. */
export const LIMITS = { boards: 20, inbox: 200, cardsPerBoard: 500, storageBytes: STORAGE_CAP_BYTES } as const;

export type Usage = {
  boards: number;
  inbox: number;
  /** The fullest board (archived cards count, as in the limit). */
  biggestBoard: { name: string; cards: number } | null;
  storageBytes: number;
};

/** What the signed-in person uses of each limit. Archived items count, like the limits themselves. */
export async function getUsage(db: Db, userId: string): Promise<Result<Usage>> {
  const [boards, inbox, storage] = await Promise.all([
    db.from("boards").select("name, cards(count)").eq("user_id", userId),
    db.from("cards").select("id", { count: "exact", head: true }).eq("user_id", userId).is("board_id", null),
    storageUsed(db),
  ]);
  if (boards.error) return { ok: false, error: friendlyDbError(boards.error) };
  if (inbox.error) return { ok: false, error: friendlyDbError(inbox.error) };
  if (!storage.ok) return storage;

  const sizes = boards.data.map((board) => ({ name: board.name, cards: board.cards[0]?.count ?? 0 }));
  const biggestBoard = sizes.reduce<Usage["biggestBoard"]>((max, board) => (!max || board.cards > max.cards ? board : max), null);
  return {
    ok: true,
    data: { boards: boards.data.length, inbox: inbox.count ?? 0, biggestBoard, storageBytes: storage.data },
  };
}
