import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";

import { positionAfterMove, positionForIndex } from "@/lib/positions";
import type { createBoardSchema, moveSchema, reorderSchema, updateBoardSchema } from "@/lib/schemas/boards";
import type { Database } from "@/server/db/database.types";
import { friendlyDbError, type Result } from "@/server/errors";

import { photoFilesOfBoard, removePhotoFiles } from "./attachments";

/**
 * Board business logic, shared by the web app (Server Actions) and later by
 * Claude's MCP tools. Every function receives a Supabase client that acts as
 * the signed-in user, so row-level security limits it to their own data, and
 * input that was already validated with the zod schemas.
 */

export type Db = SupabaseClient<Database>;
type BoardRow = Database["public"]["Tables"]["boards"]["Row"];
type ColumnRow = Database["public"]["Tables"]["board_columns"]["Row"];
type TagRow = Database["public"]["Tables"]["tags"]["Row"];

export type BoardSummary = Pick<BoardRow, "id" | "name" | "color" | "icon" | "position"> & {
  /** The board's owner; someone else's id means the board is shared with you. */
  ownerId: string;
};
export type BoardDetail = BoardSummary & {
  /** Short key for card IDs, e.g. "GAM" in GAM-012. */
  key: string;
  columns: Pick<ColumnRow, "id" | "name" | "position" | "color">[];
  tags: Pick<TagRow, "id" | "name" | "color">[];
};

/**
 * Active (not archived) boards you can see: your own in sidebar order, then
 * boards shared with you by name (their order belongs to their owner).
 */
export async function listBoards(db: Db, viewerId: string): Promise<Result<BoardSummary[]>> {
  const { data, error } = await db
    .from("boards")
    .select("id, name, color, icon, position, user_id")
    .is("archived_at", null)
    .order("position");
  if (error) return { ok: false, error: friendlyDbError(error) };
  const boards = data.map(({ user_id, ...board }) => ({ ...board, ownerId: user_id }));
  const own = boards.filter((board) => board.ownerId === viewerId);
  const shared = boards.filter((board) => board.ownerId !== viewerId).sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, data: [...own, ...shared] };
}

/**
 * Boards a card on `ownerId`'s boards can move to: that owner's active boards
 * the viewer can edit (all of them for the owner; for a member, the ones they
 * are an editor of). Sidebar order.
 */
export async function boardsToMoveTo(
  db: Db,
  ownerId: string,
  viewerId: string,
): Promise<Result<Pick<BoardSummary, "id" | "name" | "color">[]>> {
  const { data, error } = await db
    .from("boards")
    .select("id, name, color")
    .eq("user_id", ownerId)
    .is("archived_at", null)
    .order("position");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (ownerId === viewerId) return { ok: true, data };

  const { data: memberships, error: memberError } = await db
    .from("board_members")
    .select("board_id")
    .eq("user_id", viewerId)
    .eq("role", "editor");
  if (memberError) return { ok: false, error: friendlyDbError(memberError) };
  const editable = new Set(memberships.map((m) => m.board_id));
  return { ok: true, data: data.filter((board) => editable.has(board.id)) };
}

/** Everything Claude needs to refer to boards by name: columns (with card counts) and tags. */
export type BoardOverview = {
  id: string;
  name: string;
  color: string;
  icon: string;
  /** The owner; someone else means the board is shared with you. */
  ownerId: string;
  columns: { id: string; name: string; color: string | null; cardCount: number }[];
  tags: { id: string; name: string; color: string }[];
};

/**
 * Active boards in sidebar order, each with its columns in order (and how many
 * active cards each holds) and its tags; plus the inbox card count.
 */
export async function listBoardOverview(db: Db): Promise<Result<{ boards: BoardOverview[]; inboxCount: number }>> {
  const [boards, inbox] = await Promise.all([
    db
      .from("boards")
      .select("id, name, color, icon, user_id, board_columns(id, name, color, position, cards(count)), tags(id, name, color)")
      .is("archived_at", null)
      // Only active cards are counted.
      .is("board_columns.cards.archived_at", null)
      .order("position")
      .order("position", { referencedTable: "board_columns" })
      .order("name", { referencedTable: "tags" }),
    db.from("cards").select("id", { count: "exact", head: true }).is("board_id", null).is("archived_at", null),
  ]);
  if (boards.error) return { ok: false, error: friendlyDbError(boards.error) };
  if (inbox.error) return { ok: false, error: friendlyDbError(inbox.error) };

  return {
    ok: true,
    data: {
      boards: boards.data.map((board) => ({
        id: board.id,
        name: board.name,
        color: board.color,
        icon: board.icon,
        ownerId: board.user_id,
        columns: board.board_columns.map((column) => ({
          id: column.id,
          name: column.name,
          color: column.color,
          cardCount: column.cards[0]?.count ?? 0,
        })),
        tags: board.tags,
      })),
      inboxCount: inbox.count ?? 0,
    },
  };
}

/** Whether this user has an active (not archived) board with this id. */
export async function isActiveBoard(db: Db, id: string): Promise<Result<boolean>> {
  const { data, error } = await db.from("boards").select("id").eq("id", id).is("archived_at", null).maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data !== null };
}

/** One active board with its columns and tags. */
export async function getBoard(db: Db, id: string): Promise<Result<BoardDetail | null>> {
  const { data, error } = await db
    .from("boards")
    .select("id, name, color, icon, position, key, user_id, board_columns(id, name, position, color), tags(id, name, color)")
    .eq("id", id)
    .is("archived_at", null)
    .order("position", { referencedTable: "board_columns" })
    .order("name", { referencedTable: "tags" })
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: true, data: null };
  const { board_columns, tags, user_id, ...board } = data;
  return { ok: true, data: { ...board, ownerId: user_id, columns: board_columns, tags } };
}

export async function createBoard(db: Db, input: z.output<typeof createBoardSchema>): Promise<Result<BoardSummary>> {
  const { data, error } = await db
    .rpc("create_board", { p_name: input.name, p_color: input.color, p_icon: input.icon })
    .single();
  if (error || !data) return { ok: false, error: friendlyDbError(error) };
  const { id, name, color, icon, position, user_id } = data;
  return { ok: true, data: { id, name, color, icon, position, ownerId: user_id } };
}

export async function updateBoard(db: Db, input: z.output<typeof updateBoardSchema>): Promise<Result<null>> {
  const { id, ...changes } = input;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };
  const { data, error } = await db.from("boards").update(changes).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}

/** Moves a board one place up or down in the sidebar (one row changes). */
export async function moveBoard(db: Db, viewerId: string, input: z.output<typeof moveSchema>): Promise<Result<null>> {
  // Only your own boards have an order you can change.
  const all = await listBoards(db, viewerId);
  if (!all.ok) return all;
  const list = { data: all.data.filter((b) => b.ownerId === viewerId) };
  const index = list.data.findIndex((b) => b.id === input.id);
  if (index === -1) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  const position = positionAfterMove(
    list.data.map((b) => b.position),
    index,
    input.direction,
  );
  if (position === null) return { ok: true, data: null }; // already first/last
  const { error } = await db.from("boards").update({ position }).eq("id", input.id);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Drag and drop: puts a board at `toIndex` in the sidebar (one row changes). */
export async function reorderBoard(db: Db, viewerId: string, input: z.output<typeof reorderSchema>): Promise<Result<null>> {
  // Only your own boards have an order you can change.
  const all = await listBoards(db, viewerId);
  if (!all.ok) return all;
  const list = { data: all.data.filter((b) => b.ownerId === viewerId) };
  if (!list.data.some((b) => b.id === input.id)) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };

  const others = list.data.filter((b) => b.id !== input.id).map((b) => b.position);
  const position = positionForIndex(others, input.toIndex);
  const { error } = await db.from("boards").update({ position }).eq("id", input.id);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/**
 * Deletes a board with its columns, tags and cards for good, and erases their
 * history (database function public.delete_permanently). Cannot be undone.
 */
export async function deleteBoardPermanently(db: Db, id: string): Promise<Result<null>> {
  const photoFiles = await photoFilesOfBoard(db, id);
  const { error } = await db.rpc("delete_permanently", { p_entity_type: "board", p_id: id });
  if (error) return { ok: false, error: friendlyDbError(error) };
  await removePhotoFiles(db, photoFiles);
  return { ok: true, data: null };
}

/**
 * Brings an archived board back (with its cards) to its old place in the sidebar.
 * Logged like any change, so it can be undone.
 */
export async function restoreBoard(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db
    .from("boards")
    .update({ archived_at: null })
    .eq("id", id)
    .not("archived_at", "is", null)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}

/** Hides a board (and its cards) without deleting anything; can be undone. */
export async function archiveBoard(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db
    .from("boards")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .is("archived_at", null)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}
