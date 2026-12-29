import "server-only";

import { cardRef } from "@/lib/card-ref";
import type { ExportedBoard, ExportedCard } from "@/lib/item-export";
import { shownName } from "@/lib/schemas/profile";
import { totalTracked } from "@/lib/time";
import type { BoardRole } from "@/lib/schemas/sharing";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";
import { getBoardPeople } from "./members";
import { getProfile } from "./profile";

/**
 * Loads ONE board or ONE card for export. Every query runs as the signed-in
 * person, so row-level security decides what can be exported: their own boards,
 * boards shared with them, their own inbox. Someone else's board looks missing.
 */

const CARD_FIELDS =
  "id, board_id, column_id, number, title, description, priority, due_date, estimate_minutes, blocked_reason, archived_at, created_at, updated_at, " +
  "card_tags!card_tags_card_id_board_id_fkey(tags(name)), checklist_items(text, done, position), card_links(url, label, position), " +
  "card_comments(body, author_id, actor, created_at, edited_at), card_assignees!card_assignees_card_id_board_id_fkey(assignee_id), " +
  "card_attachments(kind, file_name, size_bytes, position), time_entries(started_at, ended_at)";

// The select list is built from parts, so the typed query helper cannot read it:
// the row shape is written out here (and checked by the export tests).
type CardRow = {
  id: string;
  board_id: string | null;
  column_id: string | null;
  number: number | null;
  title: string;
  description: string;
  priority: ExportedCard["priority"];
  due_date: string | null;
  estimate_minutes: number | null;
  blocked_reason: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  card_tags: { tags: { name: string } | null }[];
  checklist_items: { text: string; done: boolean; position: number }[];
  card_links: { url: string; label: string | null; position: number }[];
  card_comments: { body: string; author_id: string | null; actor: "user" | "claude"; created_at: string; edited_at: string | null }[];
  card_assignees: { assignee_id: string }[];
  card_attachments: { kind: string; file_name: string | null; size_bytes: number; position: number }[];
  time_entries: { started_at: string; ended_at: string | null }[];
};

const byPosition = <T extends { position: number }>(rows: T[]) => [...rows].sort((a, b) => a.position - b.position);

function toExportedCard(
  row: CardRow,
  context: { boardKey: string | null; columnName: string | null; nameOf: (id: string | null) => string },
): ExportedCard {
  let photo = 0;
  return {
    ref: context.boardKey && row.number !== null ? cardRef(context.boardKey, row.number) : null,
    title: row.title,
    description: row.description,
    column: context.columnName,
    priority: row.priority,
    dueDate: row.due_date,
    estimateMinutes: row.estimate_minutes,
    trackedMinutes: totalTracked(row.time_entries.map((e) => ({ startedAt: e.started_at, endedAt: e.ended_at }))),
    blockedReason: row.blocked_reason,
    tags: row.card_tags.flatMap((link) => (link.tags ? [link.tags.name] : [])),
    assignees: row.card_assignees.map((a) => context.nameOf(a.assignee_id)),
    checklist: byPosition(row.checklist_items).map(({ text, done }) => ({ text, done })),
    links: byPosition(row.card_links).map(({ url, label }) => ({ url, label })),
    comments: [...row.card_comments]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((comment) => ({
        author: context.nameOf(comment.author_id),
        writtenBy: comment.actor,
        text: comment.body,
        createdAt: comment.created_at,
        edited: comment.edited_at !== null,
      })),
    attachments: byPosition(row.card_attachments).map((file) => ({
      name: file.file_name ?? `Photo ${(photo += 1)}`,
      kind: file.kind === "pdf" ? ("pdf" as const) : ("image" as const),
      sizeBytes: file.size_bytes,
    })),
    archived: row.archived_at !== null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Names by user id for a board's people; anyone else (left the board, deleted) gets a neutral label. */
async function namesFor(
  db: Db,
  board: { id: string; ownerId: string } | null,
  viewer: { id: string; email: string | null },
): Promise<Result<{ nameOf: (id: string | null) => string; people: { name: string; role: BoardRole }[] }>> {
  if (!board) {
    // An inbox card: only the person themselves can be on it.
    const profile = await getProfile(db, viewer.id);
    const me = shownName(profile.ok ? profile.data.displayName : null, viewer.email);
    return { ok: true, data: { nameOf: (id) => (id === viewer.id ? me : id ? "Someone" : "Deleted user"), people: [] } };
  }
  const team = await getBoardPeople(db, board, viewer);
  if (!team.ok) return team;
  const names = new Map(team.data.people.map((person) => [person.id, person.name]));
  return {
    ok: true,
    data: {
      nameOf: (id) => (id === null ? "Deleted user" : (names.get(id) ?? "Former member")),
      people: team.data.people.map((person) => ({ name: person.name, role: person.role })),
    },
  };
}

/** One board with its active cards, column by column in board order. null = not found (or not yours). */
export async function loadBoardExport(
  db: Db,
  boardId: string,
  viewer: { id: string; email: string | null },
): Promise<Result<ExportedBoard | null>> {
  const { data: board, error } = await db
    .from("boards")
    .select("id, name, key, user_id, board_columns(id, name, position), tags(name)")
    .eq("id", boardId)
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!board) return { ok: true, data: null };

  const { data: cards, error: cardError } = await db
    .from("cards")
    .select(CARD_FIELDS)
    .eq("board_id", boardId)
    .is("archived_at", null)
    .order("position")
    .overrideTypes<CardRow[], { merge: false }>();
  if (cardError) return { ok: false, error: friendlyDbError(cardError) };

  const names = await namesFor(db, { id: board.id, ownerId: board.user_id }, viewer);
  if (!names.ok) return names;
  const columns = [...board.board_columns].sort((a, b) => a.position - b.position);

  return {
    ok: true,
    data: {
      name: board.name,
      key: board.key,
      tags: board.tags.map((tag) => tag.name).sort(),
      people: names.data.people,
      columns: columns.map((column) => ({
        name: column.name,
        cards: cards
          .filter((card) => card.column_id === column.id)
          .map((card) => toExportedCard(card, { boardKey: board.key, columnName: column.name, nameOf: names.data.nameOf })),
      })),
    },
  };
}

/** One card (archived ones too), with the name of its board. null = not found (or not yours). */
export async function loadCardExport(
  db: Db,
  cardId: string,
  viewer: { id: string; email: string | null },
): Promise<Result<{ card: ExportedCard; boardName: string | null } | null>> {
  const { data: card, error } = await db
    .from("cards")
    .select(CARD_FIELDS)
    .eq("id", cardId)
    .maybeSingle()
    .overrideTypes<CardRow | null, { merge: false }>();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!card) return { ok: true, data: null };

  let board: { id: string; name: string; key: string; user_id: string } | null = null;
  let columnName: string | null = null;
  if (card.board_id) {
    const { data, error: boardError } = await db
      .from("boards")
      .select("id, name, key, user_id, board_columns(id, name)")
      .eq("id", card.board_id)
      .maybeSingle();
    if (boardError) return { ok: false, error: friendlyDbError(boardError) };
    if (data) {
      board = { id: data.id, name: data.name, key: data.key, user_id: data.user_id };
      columnName = data.board_columns.find((column) => column.id === card.column_id)?.name ?? null;
    }
  }

  const names = await namesFor(db, board ? { id: board.id, ownerId: board.user_id } : null, viewer);
  if (!names.ok) return names;
  return {
    ok: true,
    data: {
      card: toExportedCard(card, { boardKey: board?.key ?? null, columnName: card.board_id ? columnName : "Inbox", nameOf: names.data.nameOf }),
      boardName: board?.name ?? null,
    },
  };
}
