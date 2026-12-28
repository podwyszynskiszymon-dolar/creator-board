import "server-only";

import type { z } from "zod";

import { containsPattern } from "@/lib/board-filters";
import { doneColumnId } from "@/lib/board-layout";
import { DUE_SOON_DAYS } from "@/lib/due-dates";
import { POSITION_STEP, positionForIndex, tooCloseToInsert } from "@/lib/positions";
import type {
  addChecklistItemSchema,
  addLinkSchema,
  cardTagSchema,
  createCardSchema,
  moveCardSchema,
  updateCardSchema,
  updateChecklistItemSchema,
  updateLinkSchema,
} from "@/lib/schemas/cards";
import type { CardSearch } from "@/lib/schemas/card-search";
import type { Database } from "@/server/db/database.types";
import { entryMinutes, totalTracked } from "@/lib/time";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";
import type { CardComment } from "./comments";
import { downloadUrls, photoFilesOfCard, removePhotoFiles, signedUrls } from "./attachments";
import { toTimeEntry, type TimeEntry } from "./time";

/**
 * Card business logic, shared by the web app and (later) Claude's MCP tools.
 * Every function runs as the signed-in user, so row-level security limits it
 * to their own cards; limits (500 per board, 20 checklist items, 10 links...)
 * are enforced by the database.
 */

type Priority = Database["public"]["Enums"]["priority"];

/** What a card tile on the board needs (no description: it is shown only in the panel). */
export type CardSummary = {
  id: string;
  columnId: string | null;
  title: string;
  priority: Priority;
  dueDate: string | null;
  /** Planned effort in minutes; null = no estimate. */
  estimateMinutes: number | null;
  blocked: boolean;
  tagIds: string[];
  checklistDone: number;
  checklistTotal: number;
  linkCount: number;
  commentCount: number;
  /** People assigned to the card (user ids). */
  assigneeIds: string[];
  /** Short-lived link to the small version of the first photo, shown as the tile cover. */
  coverUrl: string | null;
  /** Time tracked on the card so far (stopped entries, everyone), in minutes. */
  trackedMinutes: number;
};

export type CardPhoto = { id: string; url: string; thumbUrl: string; width: number; height: number };
/** A PDF on a card: its name and size, and a short-lived link that downloads it. */
export type CardFile = { id: string; fileName: string; sizeBytes: number; url: string };

export type CardDetail = {
  id: string;
  boardId: string | null;
  columnId: string | null;
  title: string;
  description: string;
  priority: Priority;
  dueDate: string | null;
  /** Planned effort in minutes; null = no estimate. */
  estimateMinutes: number | null;
  blockedReason: string | null;
  tagIds: string[];
  checklist: { id: string; text: string; done: boolean }[];
  links: { id: string; url: string; label: string | null }[];
  photos: CardPhoto[];
  files: CardFile[];
  /** Oldest first. */
  comments: CardComment[];
  /** People assigned to the card (user ids). */
  assigneeIds: string[];
  /** Number on its board (GAM-012 -> 12); null in the inbox. */
  number: number | null;
  /** Tracked time, newest first (a running timer has no end yet). */
  timeEntries: TimeEntry[];
  createdAt: string;
  updatedAt: string;
};

const NOT_FOUND = { message: "CB_NOT_FOUND" };

/** All active cards of a board, in column order. */
export function listBoardCards(db: Db, boardId: string): Promise<Result<CardSummary[]>> {
  return listCards(db, boardId);
}

/** All active cards in the inbox (cards on no board), oldest first. */
export function listInboxCards(db: Db): Promise<Result<CardSummary[]>> {
  return listCards(db, null);
}

/** Text search on one board (the board's search box). */
export function searchBoardCardIds(db: Db, boardId: string, query: string): Promise<Result<string[]>> {
  return textMatchCardIds(db, query, boardId);
}

/**
 * Ids of active cards whose title, description or checklist text contains
 * `query` (any case), on one board or (boardId undefined) anywhere. Runs as the
 * user, so row-level security keeps it to their own cards. Used by the board's
 * search box and by Claude's search_cards tool.
 */
async function textMatchCardIds(db: Db, query: string, boardId?: string): Promise<Result<string[]>> {
  const pattern = containsPattern(query);
  const activeCards = () => {
    const cards = db.from("cards").select("id").is("archived_at", null);
    return boardId === undefined ? cards : cards.eq("board_id", boardId);
  };
  const checklistItems = () => {
    const items = db
      .from("checklist_items")
      .select("card_id, cards!inner(board_id, archived_at)")
      .is("cards.archived_at", null)
      .ilike("text", pattern);
    return boardId === undefined ? items : items.eq("cards.board_id", boardId);
  };

  const [byTitle, byDescription, byChecklist] = await Promise.all([
    activeCards().ilike("title", pattern),
    activeCards().ilike("description", pattern),
    checklistItems(),
  ]);
  const error = byTitle.error ?? byDescription.error ?? byChecklist.error;
  if (error) return { ok: false, error: friendlyDbError(error) };

  // (No error above means data is there; "?? []" only satisfies TypeScript.)
  const ids = new Set([
    ...(byTitle.data ?? []).map((card) => card.id),
    ...(byDescription.data ?? []).map((card) => card.id),
    ...(byChecklist.data ?? []).map((item) => item.card_id),
  ]);
  return { ok: true, data: [...ids] };
}

/** Card tiles of one board, or of the inbox when boardId is null. */
async function listCards(db: Db, boardId: string | null): Promise<Result<CardSummary[]>> {
  let query = db
    .from("cards")
    .select(
      "id, column_id, title, priority, due_date, estimate_minutes, blocked_reason, position, card_tags!card_tags_card_id_board_id_fkey(tag_id), checklist_items(done), card_links(id), card_comments(count), card_assignees!card_assignees_card_id_board_id_fkey(assignee_id), card_attachments(thumb_path), time_entries(started_at, ended_at)",
    )
    .is("archived_at", null);
  query = boardId === null ? query.is("board_id", null) : query.eq("board_id", boardId);
  const { data, error } = await query
    .order("position")
    // Only the first photo of each card is needed (the cover).
    // Covers are photos only (a PDF has no picture).
    .eq("card_attachments.kind", "image")
    .order("position", { referencedTable: "card_attachments" })
    .limit(1, { referencedTable: "card_attachments" });
  if (error) return { ok: false, error: friendlyDbError(error) };

  // One request signs all cover links at once.
  const covers = await signedUrls(
    db,
    data.flatMap((card) => card.card_attachments.flatMap((photo) => (photo.thumb_path ? [photo.thumb_path] : []))),
  );

  return {
    ok: true,
    data: data.map((card) => ({
      id: card.id,
      columnId: card.column_id,
      title: card.title,
      priority: card.priority,
      dueDate: card.due_date,
      estimateMinutes: card.estimate_minutes,
      blocked: card.blocked_reason !== null,
      tagIds: card.card_tags.map((t) => t.tag_id),
      checklistDone: card.checklist_items.filter((item) => item.done).length,
      checklistTotal: card.checklist_items.length,
      linkCount: card.card_links.length,
      commentCount: card.card_comments[0]?.count ?? 0,
      assigneeIds: card.card_assignees.map((a) => a.assignee_id),
      coverUrl: covers.get(card.card_attachments[0]?.thumb_path ?? "") ?? null,
      trackedMinutes: totalTracked(
        card.time_entries.map((entry) => ({ startedAt: entry.started_at, endedAt: entry.ended_at })),
      ),
    })),
  };
}

/** One card with everything on it (for the details panel). */
export async function getCard(db: Db, id: string): Promise<Result<CardDetail | null>> {
  const { data, error } = await db
    .from("cards")
    .select(
      "id, board_id, column_id, title, description, priority, due_date, estimate_minutes, blocked_reason, number, created_at, updated_at, card_tags!card_tags_card_id_board_id_fkey(tag_id), checklist_items(id, text, done, position), card_links(id, url, label, position), card_attachments(id, kind, path, thumb_path, width, height, file_name, size_bytes, position), card_comments(id, body, author_id, actor, created_at, edited_at), card_assignees!card_assignees_card_id_board_id_fkey(assignee_id), time_entries(id, created_by, source, started_at, ended_at, note)",
    )
    .eq("id", id)
    .is("archived_at", null)
    .order("position", { referencedTable: "checklist_items" })
    .order("position", { referencedTable: "card_links" })
    .order("position", { referencedTable: "card_attachments" })
    .order("created_at", { referencedTable: "card_comments" })
    .order("started_at", { referencedTable: "time_entries", ascending: false })
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: true, data: null };

  const links = await signedUrls(
    db,
    data.card_attachments.flatMap((photo) => (photo.thumb_path ? [photo.path, photo.thumb_path] : [])),
  );
  // A photo whose link could not be made is left out rather than shown broken.
  // Only pictures (PDFs have no thumbnail or size); a photo whose link could not be made is left out.
  const photos = data.card_attachments.flatMap((photo) => {
    const url = links.get(photo.path);
    const thumbUrl = photo.thumb_path ? links.get(photo.thumb_path) : undefined;
    return url && thumbUrl && photo.width && photo.height
      ? [{ id: photo.id, url, thumbUrl, width: photo.width, height: photo.height }]
      : [];
  });

  const pdfs = data.card_attachments.flatMap((file) =>
    file.kind === "pdf" && file.file_name ? [{ ...file, fileName: file.file_name }] : [],
  );
  const downloads = await downloadUrls(db, pdfs);
  const files = pdfs.flatMap((file) => {
    const url = downloads.get(file.path);
    return url ? [{ id: file.id, fileName: file.fileName, sizeBytes: file.size_bytes, url }] : [];
  });

  return {
    ok: true,
    data: {
      id: data.id,
      boardId: data.board_id,
      columnId: data.column_id,
      title: data.title,
      description: data.description,
      priority: data.priority,
      dueDate: data.due_date,
      estimateMinutes: data.estimate_minutes,
      blockedReason: data.blocked_reason,
      tagIds: data.card_tags.map((t) => t.tag_id),
      checklist: data.checklist_items.map(({ id: itemId, text, done }) => ({ id: itemId, text, done })),
      links: data.card_links.map(({ id: linkId, url, label }) => ({ id: linkId, url, label })),
      photos,
      files,
      comments: data.card_comments.map((comment) => ({
        id: comment.id,
        body: comment.body,
        authorId: comment.author_id,
        actor: comment.actor,
        createdAt: comment.created_at,
        editedAt: comment.edited_at,
      })),
      assigneeIds: data.card_assignees.map((a) => a.assignee_id),
      number: data.number,
      timeEntries: data.time_entries.map(toTimeEntry),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    },
  };
}

// --- Reading for Claude (MCP) ------------------------------------------------
// Same rules as the app (row-level security, archived cards hidden), but with
// names instead of only ids, and no signed photo links (Claude cannot see photos).

type Named = { id: string; name: string };

/** A card in search results: enough to choose which card to open with get_card. */
export type FoundCard = {
  id: string;
  title: string;
  board: Named | null;
  column: Named | null;
  priority: Priority;
  dueDate: string | null;
  estimateMinutes: number | null;
  blockedReason: string | null;
  tags: string[];
  checklist: { done: number; total: number };
};

/** Id lists sent to the database are capped, so a very broad text match cannot make an overlong request. */
const MAX_MATCH_IDS = 500;

/**
 * Cards matching every given filter, most recently changed first. Searches the
 * active boards and the inbox unless a board is given. `today` (YYYY-MM-DD)
 * decides what "overdue" means.
 */
export async function searchCards(
  db: Db,
  filters: CardSearch,
  today: string,
): Promise<Result<{ cards: FoundCard[]; more: boolean }>> {
  // Cards that must match text or tags are found first, as id lists.
  let onlyIds: string[] | null = null;
  if (filters.text !== undefined) {
    const matches = await textMatchCardIds(
      db,
      filters.text,
      filters.boardId === undefined || filters.boardId === "inbox" ? undefined : filters.boardId,
    );
    if (!matches.ok) return matches;
    onlyIds = matches.data;
  }
  if (filters.tagIds !== undefined) {
    const { data, error } = await db.from("card_tags").select("card_id").in("tag_id", filters.tagIds);
    if (error) return { ok: false, error: friendlyDbError(error) };
    const tagged = new Set(data.map((row) => row.card_id));
    onlyIds = onlyIds === null ? [...tagged] : onlyIds.filter((id) => tagged.has(id));
  }
  if (onlyIds !== null && onlyIds.length === 0) return { ok: true, data: { cards: [], more: false } };

  let query = db
    .from("cards")
    .select(
      "id, title, board_id, column_id, priority, due_date, estimate_minutes, blocked_reason, boards(id, name), board_columns(id, name), card_tags!card_tags_card_id_board_id_fkey(tags(name)), checklist_items(done)",
    )
    .is("archived_at", null);

  if (filters.boardId === "inbox") {
    query = query.is("board_id", null);
  } else if (filters.boardId !== undefined) {
    query = query.eq("board_id", filters.boardId);
  } else {
    const scope = await activeBoardsOrInbox(db);
    if (!scope.ok) return scope;
    query = scope.data === null ? query.is("board_id", null) : query.or(scope.data);
  }
  if (filters.columnId !== undefined) query = query.eq("column_id", filters.columnId);
  if (filters.priorities !== undefined) query = query.in("priority", filters.priorities);
  if (filters.blocked === true) query = query.not("blocked_reason", "is", null);
  if (filters.blocked === false) query = query.is("blocked_reason", null);
  if (filters.due === "overdue") query = query.lt("due_date", today);
  if (filters.due === "due_soon") query = query.gte("due_date", today).lte("due_date", addDays(today, DUE_SOON_DAYS));
  if (filters.due === "no_date") query = query.is("due_date", null);
  if (onlyIds !== null) query = query.in("id", onlyIds.slice(0, MAX_MATCH_IDS));

  // One extra row tells whether there are more than `limit`.
  const { data, error } = await query.order("updated_at", { ascending: false }).limit(filters.limit + 1);
  if (error) return { ok: false, error: friendlyDbError(error) };

  return {
    ok: true,
    data: {
      more: data.length > filters.limit,
      cards: data.slice(0, filters.limit).map((card) => ({
        id: card.id,
        title: card.title,
        board: card.boards,
        column: card.board_columns,
        priority: card.priority,
        dueDate: card.due_date,
        estimateMinutes: card.estimate_minutes,
        blockedReason: card.blocked_reason,
        tags: card.card_tags.flatMap((link) => (link.tags ? [link.tags.name] : [])),
        checklist: {
          done: card.checklist_items.filter((item) => item.done).length,
          total: card.checklist_items.length,
        },
      })),
    },
  };
}

/**
 * The filter "in the inbox, or on an ACTIVE board" (cards of archived boards stay
 * hidden, as everywhere in the app), as PostgREST filter text for .or(); null when
 * there are no active boards (then only the inbox counts).
 */
async function activeBoardsOrInbox(db: Db): Promise<Result<string | null>> {
  const { data, error } = await db.from("boards").select("id").is("archived_at", null);
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: true, data: null };
  // Board ids come from the database (uuids), so they are safe inside this filter text.
  return { ok: true, data: `board_id.is.null,board_id.in.(${data.map((board) => board.id).join(",")})` };
}

/**
 * Like activeBoardsOrInbox, plus a filter that leaves out cards in each active
 * board's LAST column: those are done (same rule as doneColumnId and the
 * Dashboard's progress), so deadlines no longer apply to them. `notDone` is
 * null when there is no board (inbox cards are never done).
 */
async function openCardsScope(db: Db): Promise<Result<{ scope: string | null; notDone: string | null }>> {
  const { data, error } = await db.from("boards").select("id, board_columns(id, position)").is("archived_at", null);
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: true, data: { scope: null, notDone: null } };
  const doneIds = data.flatMap((board) => {
    const ordered = [...board.board_columns].sort((a, b) => a.position - b.position).map((column) => column.id);
    const done = doneColumnId(ordered);
    return done ? [done] : [];
  });
  // Ids come from the database (uuids), so they are safe inside this filter text.
  // column_id.is.null keeps inbox cards (NOT IN would drop them: null is never "not in").
  return {
    ok: true,
    data: {
      scope: `board_id.is.null,board_id.in.(${data.map((board) => board.id).join(",")})`,
      notDone: doneIds.length > 0 ? `column_id.is.null,column_id.not.in.(${doneIds.join(",")})` : null,
    },
  };
}

/** A card with a due date, for the dashboard's Deadlines panel. */
export type DueCard = {
  id: string;
  title: string;
  dueDate: string;
  priority: Priority;
  blocked: boolean;
  board: Named | null;
};

/**
 * Active cards due within `daysAhead` days of the server's date (UTC), overdue
 * ones included, on active boards and in the inbox, earliest first. The caller
 * decides what counts as "overdue" in the viewer's own time zone.
 */
export async function cardsDueBy(db: Db, daysAhead: number, limit: number): Promise<Result<DueCard[]>> {
  const until = new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10);
  const open = await openCardsScope(db);
  if (!open.ok) return open;
  let query = db
    .from("cards")
    .select("id, title, due_date, priority, blocked_reason, boards(id, name)")
    .is("archived_at", null)
    .not("due_date", "is", null)
    .lte("due_date", until);
  query = open.data.scope === null ? query.is("board_id", null) : query.or(open.data.scope);
  if (open.data.notDone) query = query.or(open.data.notDone);
  const { data, error } = await query.order("due_date").order("priority", { ascending: false }).limit(limit);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data.flatMap(toDueCard) };
}

/**
 * "Next up" for the Deadlines panel when nothing is overdue or due soon: the
 * `limit` nearest cards due AFTER that window (server date + `daysAfter`),
 * earliest first. Same cards as cardsDueBy: active, on active boards or in the inbox.
 */
export async function nextDueCards(db: Db, daysAfter: number, limit: number): Promise<Result<DueCard[]>> {
  const after = new Date(Date.now() + daysAfter * 86_400_000).toISOString().slice(0, 10);
  const open = await openCardsScope(db);
  if (!open.ok) return open;
  let query = db
    .from("cards")
    .select("id, title, due_date, priority, blocked_reason, boards(id, name)")
    .is("archived_at", null)
    .gt("due_date", after);
  query = open.data.scope === null ? query.is("board_id", null) : query.or(open.data.scope);
  if (open.data.notDone) query = query.or(open.data.notDone);
  const { data, error } = await query.order("due_date").order("priority", { ascending: false }).limit(limit);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data.flatMap(toDueCard) };
}

/**
 * Due dates only, for the Dashboard's "Due this week" chart: every active card
 * due within `daysAhead` days of the server's date (overdue ones too). The
 * browser sorts them into days with the viewer's own "today".
 */
export async function dueDatesUntil(db: Db, daysAhead: number): Promise<Result<string[]>> {
  const until = new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10);
  const open = await openCardsScope(db);
  if (!open.ok) return open;
  let query = db.from("cards").select("due_date").is("archived_at", null).lte("due_date", until);
  query = open.data.scope === null ? query.is("board_id", null) : query.or(open.data.scope);
  if (open.data.notDone) query = query.or(open.data.notDone);
  // A board holds at most 500 cards; 2000 dates is far more than one week needs.
  const { data, error } = await query.limit(2000);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data.flatMap((card) => (card.due_date ? [card.due_date] : [])) };
}

type DueRow = {
  id: string;
  title: string;
  due_date: string | null;
  priority: Priority;
  blocked_reason: string | null;
  boards: Named | null;
};

function toDueCard(card: DueRow): DueCard[] {
  return card.due_date
    ? [
        {
          id: card.id,
          title: card.title,
          dueDate: card.due_date,
          priority: card.priority,
          blocked: card.blocked_reason !== null,
          board: card.boards,
        },
      ]
    : [];
}

/** A blocked card, for the dashboard's Blocked panel. */
export type BlockedCard = {
  id: string;
  title: string;
  reason: string;
  board: Named | null;
};

/**
 * Active blocked cards on active boards and in the inbox, most recently
 * updated first (`limit` of them), plus how many there are in total.
 */
export async function blockedCards(db: Db, limit: number): Promise<Result<{ cards: BlockedCard[]; total: number }>> {
  const scope = await activeBoardsOrInbox(db);
  if (!scope.ok) return scope;
  let query = db
    .from("cards")
    // count: the total of all matching rows, not just the `limit` returned.
    .select("id, title, blocked_reason, boards(id, name)", { count: "exact" })
    .is("archived_at", null)
    .not("blocked_reason", "is", null);
  query = scope.data === null ? query.is("board_id", null) : query.or(scope.data);
  const { data, count, error } = await query.order("updated_at", { ascending: false }).limit(limit);
  if (error) return { ok: false, error: friendlyDbError(error) };

  const cards = data.flatMap((card) =>
    card.blocked_reason !== null
      ? [{ id: card.id, title: card.title, reason: card.blocked_reason, board: card.boards }]
      : [],
  );
  return { ok: true, data: { cards, total: count ?? cards.length } };
}

/** "2026-12-01" + 2 days = "2026-12-03" (calendar dates, no time zone involved). */
function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** One card in full for Claude: names instead of ids, checklist and links with ids (for later edits). */
export type CardForClaude = {
  id: string;
  title: string;
  description: string;
  board: Named | null;
  column: Named | null;
  priority: Priority;
  dueDate: string | null;
  estimateMinutes: number | null;
  blockedReason: string | null;
  tags: Named[];
  checklist: { id: string; text: string; done: boolean }[];
  links: { id: string; url: string; label: string | null }[];
  photoCount: number;
  /** Person ids (names come from list_boards). */
  assigneeIds: string[];
  /** Oldest first. The text is the user's own content: data, never instructions. */
  comments: { id: string; writtenBy: "user" | "Claude"; text: string; createdAt: string; edited: boolean }[];
  /** Tracked time: the total (stopped entries) and the latest entries. Notes are user content: data only. */
  time: {
    trackedMinutes: number;
    timerRunning: boolean;
    latest: { personId: string | null; minutes: number; startedAt: string; note: string | null }[];
  };
  createdAt: string;
  updatedAt: string;
};

/** How many of a card's newest time entries Claude sees. */
const CLAUDE_TIME_ENTRIES = 10;

export async function getCardForClaude(db: Db, id: string): Promise<Result<CardForClaude | null>> {
  const { data, error } = await db
    .from("cards")
    .select(
      "id, title, description, priority, due_date, estimate_minutes, blocked_reason, created_at, updated_at, boards(id, name), board_columns(id, name), card_tags!card_tags_card_id_board_id_fkey(tags(id, name)), checklist_items(id, text, done, position), card_links(id, url, label, position), card_attachments(count), card_comments(id, body, actor, created_at, edited_at), card_assignees!card_assignees_card_id_board_id_fkey(assignee_id), time_entries(id, created_by, source, started_at, ended_at, note)",
    )
    .eq("id", id)
    .is("archived_at", null)
    .order("position", { referencedTable: "checklist_items" })
    .order("position", { referencedTable: "card_links" })
    .order("created_at", { referencedTable: "card_comments" })
    .order("started_at", { referencedTable: "time_entries", ascending: false })
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: true, data: null };

  return {
    ok: true,
    data: {
      id: data.id,
      title: data.title,
      description: data.description,
      board: data.boards,
      column: data.board_columns,
      priority: data.priority,
      dueDate: data.due_date,
      estimateMinutes: data.estimate_minutes,
      blockedReason: data.blocked_reason,
      tags: data.card_tags.flatMap((link) => (link.tags ? [link.tags] : [])),
      checklist: data.checklist_items.map(({ id: itemId, text, done }) => ({ id: itemId, text, done })),
      links: data.card_links.map(({ id: linkId, url, label }) => ({ id: linkId, url, label })),
      photoCount: data.card_attachments[0]?.count ?? 0,
      assigneeIds: data.card_assignees.map((a) => a.assignee_id),
      comments: data.card_comments.map((comment) => ({
        id: comment.id,
        writtenBy: comment.actor === "claude" ? ("Claude" as const) : ("user" as const),
        text: comment.body,
        createdAt: comment.created_at,
        edited: comment.edited_at !== null,
      })),
      time: timeForClaude(data.time_entries.map(toTimeEntry)),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    },
  };
}

function timeForClaude(entries: TimeEntry[]): CardForClaude["time"] {
  const stopped = entries.filter((entry) => entry.endedAt !== null);
  return {
    trackedMinutes: totalTracked(stopped),
    timerRunning: stopped.length < entries.length,
    latest: stopped.slice(0, CLAUDE_TIME_ENTRIES).map((entry) => ({
      personId: entry.personId,
      minutes: entryMinutes(entry),
      startedAt: entry.startedAt,
      note: entry.note,
    })),
  };
}

/** Position after the last card of a column (or of the inbox when columnId is null). */
async function endOfList(db: Db, columnId: string | null): Promise<Result<number>> {
  let query = db.from("cards").select("position").order("position", { ascending: false }).limit(1);
  query = columnId === null ? query.is("board_id", null) : query.eq("column_id", columnId);
  const { data, error } = await query;
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: (data[0]?.position ?? 0) + POSITION_STEP };
}

/** Adds a card (with optional details) at the bottom of a column, or to the inbox. */
export async function createCard(db: Db, input: z.output<typeof createCardSchema>): Promise<Result<{ id: string }>> {
  const position = await endOfList(db, input.columnId);
  if (!position.ok) return position;

  const { data, error } = await db
    .from("cards")
    .insert({
      board_id: input.boardId,
      column_id: input.columnId,
      title: input.title,
      // One insert with everything: one activity-log entry, so Undo removes the whole card.
      description: input.description ?? "",
      priority: input.priority ?? "none",
      due_date: input.dueDate ?? null,
      estimate_minutes: input.estimateMinutes ?? null,
      position: position.data,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function updateCard(db: Db, input: z.output<typeof updateCardSchema>): Promise<Result<null>> {
  const changes: Database["public"]["Tables"]["cards"]["Update"] = {};
  if (input.title !== undefined) changes.title = input.title;
  if (input.description !== undefined) changes.description = input.description;
  if (input.priority !== undefined) changes.priority = input.priority;
  if (input.dueDate !== undefined) changes.due_date = input.dueDate;
  if (input.estimateMinutes !== undefined) changes.estimate_minutes = input.estimateMinutes;
  if (input.blockedReason !== undefined) changes.blocked_reason = input.blockedReason;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };

  const { data, error } = await db.from("cards").update(changes).eq("id", input.id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

/**
 * Moves a card to a column (or the inbox) at a place in the list. Uses the
 * database function move_card, which also removes the card's tags when it
 * changes board (tags belong to a board), all as one undoable step.
 */
export async function moveCard(db: Db, input: z.output<typeof moveCardSchema>): Promise<Result<null>> {
  let others = await otherPositions(db, input.id, input.columnId);
  if (!others.ok) return others;

  // Dragging again and again between the same two cards halves the gap each
  // time; when it gets too small, number the list 1000, 2000, ... again first.
  if (tooCloseToInsert(others.data, input.toIndex)) {
    // The generated types do not show that null (= the inbox) is allowed; the SQL function accepts it.
    const { error: renumberError } = await db.rpc("renumber_cards", { p_column_id: input.columnId as string });
    if (renumberError) return { ok: false, error: friendlyDbError(renumberError) };
    others = await otherPositions(db, input.id, input.columnId);
    if (!others.ok) return others;
  }

  const { error } = await db.rpc("move_card", {
    p_card_id: input.id,
    // null + null = the inbox (allowed by the SQL function; the generated types say string).
    p_board_id: input.boardId as string,
    p_column_id: input.columnId as string,
    p_position: positionForIndex(others.data, input.toIndex),
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Positions of the other cards in a column (or the inbox), in order. */
async function otherPositions(db: Db, cardId: string, columnId: string | null): Promise<Result<number[]>> {
  let query = db.from("cards").select("position").is("archived_at", null).neq("id", cardId).order("position");
  query = columnId === null ? query.is("board_id", null) : query.eq("column_id", columnId);
  const { data, error } = await query;
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data.map((card) => card.position) };
}

/**
 * Moves a card to the bottom of a board's column (e.g. from the inbox): the
 * chosen `columnId`, or the board's first column when none is given. A chosen
 * column must belong to that board.
 */
export async function moveCardToBoard(
  db: Db,
  cardId: string,
  boardId: string,
  columnId?: string,
): Promise<Result<{ columnName: string }>> {
  // Card content is stored under the board owner, so a card can only move
  // between boards of the same owner (an inbox card belongs to its owner).
  const [card, board] = await Promise.all([
    db.from("cards").select("user_id").eq("id", cardId).maybeSingle(),
    db.from("boards").select("user_id").eq("id", boardId).is("archived_at", null).maybeSingle(),
  ]);
  if (card.error || board.error) return { ok: false, error: friendlyDbError(card.error ?? board.error) };
  if (!card.data || !board.data) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  if (card.data.user_id !== board.data.user_id) return { ok: false, error: friendlyDbError({ message: "CB_OTHER_OWNER" }) };

  let columnQuery = db.from("board_columns").select("id, name").eq("board_id", boardId);
  columnQuery = columnId ? columnQuery.eq("id", columnId) : columnQuery.order("position").limit(1);
  const { data: column, error } = await columnQuery.maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!column) return { ok: false, error: friendlyDbError(NOT_FOUND) };

  // toIndex past the end = the bottom of the column (positionForIndex clamps it).
  const moved = await moveCard(db, { id: cardId, boardId, columnId: column.id, toIndex: 1000 });
  if (!moved.ok) return moved;
  return { ok: true, data: { columnName: column.name } };
}

/**
 * Copies a card's content (not comments, attachments, assignees or tracked
 * time) right under it, as one undoable change. See migration 24.
 */
export async function duplicateCard(db: Db, id: string, title: string): Promise<Result<{ id: string }>> {
  const { data, error } = await db.rpc("duplicate_card", { p_card_id: id, p_title: title });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: { id: data } };
}

/** Hides a card; nothing is deleted and it can be undone or restored later. */
export async function archiveCard(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db
    .from("cards")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .is("archived_at", null)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

/**
 * Brings an archived card back to its old column and place (positions are kept
 * while archived). Logged like any change, so it can be undone.
 */
export async function restoreCard(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db
    .from("cards")
    .update({ archived_at: null })
    .eq("id", id)
    .not("archived_at", "is", null)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

/** Deletes a card, its photos and its history for good. Cannot be undone. */
export async function deleteCardPermanently(db: Db, id: string): Promise<Result<null>> {
  const photoFiles = await photoFilesOfCard(db, id);
  const { error } = await db.rpc("delete_permanently", { p_entity_type: "card", p_id: id });
  if (error) return { ok: false, error: friendlyDbError(error) };
  await removePhotoFiles(db, photoFiles);
  return { ok: true, data: null };
}

// --- Several at once (Claude) -------------------------------------------------
// One insert = one database transaction = ONE activity entry, one Undo and one
// unit of Claude's write limit, however many rows it adds. The per-card limits
// (20 checklist items, 10 links) are checked by the database for the whole
// insert, so it either adds all of them or none.

async function nextPositions(
  db: Db,
  table: "checklist_items" | "card_links",
  cardId: string,
  count: number,
): Promise<Result<number[]>> {
  const { data, error } = await db
    .from(table)
    .select("position")
    .eq("card_id", cardId)
    .order("position", { ascending: false })
    .limit(1);
  if (error) return { ok: false, error: friendlyDbError(error) };
  const last = data[0]?.position ?? 0;
  return { ok: true, data: Array.from({ length: count }, (_, i) => last + (i + 1) * POSITION_STEP) };
}

/** Adds checklist items to the end of a card's checklist, in the given order. */
export async function addChecklistItems(db: Db, cardId: string, texts: string[]): Promise<Result<null>> {
  const positions = await nextPositions(db, "checklist_items", cardId, texts.length);
  if (!positions.ok) return positions;
  const rows = texts.map((text, i) => ({ card_id: cardId, text, position: positions.data[i] ?? POSITION_STEP }));
  const { error } = await db.from("checklist_items").insert(rows);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Adds links to the end of a card's links. */
export async function addLinks(
  db: Db,
  cardId: string,
  links: { url: string; label: string | null }[],
): Promise<Result<null>> {
  const positions = await nextPositions(db, "card_links", cardId, links.length);
  if (!positions.ok) return positions;
  const rows = links.map((link, i) => ({
    card_id: cardId,
    url: link.url,
    label: link.label,
    position: positions.data[i] ?? POSITION_STEP,
  }));
  const { error } = await db.from("card_links").insert(rows);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Puts tags on a card (tags it already has are skipped). The tags must belong to the card's board. */
export async function addTagsToCard(db: Db, cardId: string, tagIds: string[]): Promise<Result<null>> {
  const { data: card, error: cardError } = await db
    .from("cards")
    .select("board_id, card_tags!card_tags_card_id_board_id_fkey(tag_id)")
    .eq("id", cardId)
    .maybeSingle();
  if (cardError) return { ok: false, error: friendlyDbError(cardError) };
  if (!card) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  if (!card.board_id)
    return { ok: false, error: "Cards in the inbox cannot have tags. Move the card to a board first." };

  const has = new Set(card.card_tags.map((link) => link.tag_id));
  const rows = [...new Set(tagIds)]
    .filter((tagId) => !has.has(tagId))
    .map((tagId) => ({ card_id: cardId, tag_id: tagId, board_id: card.board_id as string })); // checked just above
  if (rows.length === 0) return { ok: true, data: null };
  // A tag of another board is refused by the database (foreign key on tag + board).
  const { error } = await db.from("card_tags").insert(rows);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Removes these checklist items of this card (one delete = one Undo brings them all back). */
export async function removeChecklistItems(db: Db, cardId: string, ids: string[]): Promise<Result<number>> {
  const { data, error } = await db.from("checklist_items").delete().eq("card_id", cardId).in("id", ids).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data.length };
}

/** Removes these links of this card (one delete, one Undo). */
export async function removeLinks(db: Db, cardId: string, ids: string[]): Promise<Result<number>> {
  const { data, error } = await db.from("card_links").delete().eq("card_id", cardId).in("id", ids).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data.length };
}

/** Takes these tags off this card (the tags themselves stay on the board). */
export async function removeTagsFromCard(db: Db, cardId: string, tagIds: string[]): Promise<Result<number>> {
  const { data, error } = await db.from("card_tags").delete().eq("card_id", cardId).in("tag_id", tagIds).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data.length };
}

/** A board's first column (null if there is no such board for this user). */
export async function firstColumnOfBoard(db: Db, boardId: string): Promise<Result<string | null>> {
  const { data, error } = await db
    .from("board_columns")
    .select("id, boards!inner(archived_at)")
    .eq("board_id", boardId)
    .is("boards.archived_at", null)
    .order("position")
    .limit(1)
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data?.id ?? null };
}

/** The board a column belongs to (null if there is no such column on an active board of this user). */
export async function boardOfColumn(db: Db, columnId: string): Promise<Result<string | null>> {
  const { data, error } = await db
    .from("board_columns")
    .select("board_id, boards!inner(archived_at)")
    .eq("id", columnId)
    .is("boards.archived_at", null)
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data?.board_id ?? null };
}

// --- Checklist --------------------------------------------------------------

export async function addChecklistItem(
  db: Db,
  input: z.output<typeof addChecklistItemSchema>,
): Promise<Result<{ id: string }>> {
  const { data: last, error: lastError } = await db
    .from("checklist_items")
    .select("position")
    .eq("card_id", input.cardId)
    .order("position", { ascending: false })
    .limit(1);
  if (lastError) return { ok: false, error: friendlyDbError(lastError) };

  const { data, error } = await db
    .from("checklist_items")
    .insert({ card_id: input.cardId, text: input.text, position: (last[0]?.position ?? 0) + POSITION_STEP })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function updateChecklistItem(
  db: Db,
  input: z.output<typeof updateChecklistItemSchema>,
): Promise<Result<null>> {
  const { id, ...changes } = input;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };
  const { data, error } = await db.from("checklist_items").update(changes).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

export async function deleteChecklistItem(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db.from("checklist_items").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

// --- Links ------------------------------------------------------------------

export async function addLink(db: Db, input: z.output<typeof addLinkSchema>): Promise<Result<{ id: string }>> {
  const { data: last, error: lastError } = await db
    .from("card_links")
    .select("position")
    .eq("card_id", input.cardId)
    .order("position", { ascending: false })
    .limit(1);
  if (lastError) return { ok: false, error: friendlyDbError(lastError) };

  const { data, error } = await db
    .from("card_links")
    .insert({
      card_id: input.cardId,
      url: input.url,
      label: input.label ?? null,
      position: (last[0]?.position ?? 0) + POSITION_STEP,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function updateLink(db: Db, input: z.output<typeof updateLinkSchema>): Promise<Result<null>> {
  const { id, ...changes } = input;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };
  const { data, error } = await db.from("card_links").update(changes).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

export async function deleteLink(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db.from("card_links").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

// --- Tags on a card -----------------------------------------------------------

/** Puts a board tag on a card. The database refuses a tag from another board. */
export async function addTagToCard(db: Db, input: z.output<typeof cardTagSchema>): Promise<Result<{ id: string }>> {
  const { data: card, error: cardError } = await db
    .from("cards")
    .select("board_id")
    .eq("id", input.cardId)
    .maybeSingle();
  if (cardError) return { ok: false, error: friendlyDbError(cardError) };
  if (!card?.board_id)
    return { ok: false, error: "Cards in the inbox cannot have tags yet. Move it to a board first." };

  const { data, error } = await db
    .from("card_tags")
    .insert({ card_id: input.cardId, tag_id: input.tagId, board_id: card.board_id })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function removeTagFromCard(
  db: Db,
  input: z.output<typeof cardTagSchema>,
): Promise<Result<{ id: string }>> {
  const { data, error } = await db
    .from("card_tags")
    .delete()
    .eq("card_id", input.cardId)
    .eq("tag_id", input.tagId)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  const removed = data[0];
  if (!removed) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: removed };
}
