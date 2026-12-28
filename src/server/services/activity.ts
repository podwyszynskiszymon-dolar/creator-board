import "server-only";

import { z } from "zod";

import type { ActivityEntry, ActivityStats, ActorFilter } from "@/lib/activity";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";
import { peopleByIds } from "./members";

/** How many changes one page of the Activity view shows. */
export const ACTIVITY_PAGE_SIZE = 30;

/**
 * One row of public.activity_feed. Checked at runtime because the generated
 * types claim the name columns are never null, but they are when the board,
 * card, tag or column was deleted since.
 */
const snapshotSchema = z.record(z.string(), z.unknown()).nullable();
const feedRowSchema = z.object({
  tx_id: z.number(),
  last_id: z.number(),
  created_at: z.string(),
  actor: z.enum(["user", "claude"]),
  // null when the person's account is gone (on delete set null).
  actor_id: z.string().nullable(),
  row_count: z.number(),
  undone: z.boolean(),
  is_undo: z.boolean(),
  can_undo: z.boolean(),
  entity_type: z.string(),
  action: z.enum(["insert", "update", "delete"]),
  changed_fields: z.array(z.string()),
  before: snapshotSchema,
  after: snapshotSchema,
  board_name: z.string().nullable(),
  card_title: z.string().nullable(),
  tag_name: z.string().nullable(),
  from_column: z.string().nullable(),
  to_column: z.string().nullable(),
  from_board: z.string().nullable(),
  to_board: z.string().nullable(),
});

export type ActivityPage = {
  entries: ActivityEntry[];
  /** Pass back as `beforeId` to load older changes; null when there are none. */
  nextBeforeId: number | null;
};

/** One page of the user's history, newest first, one entry per change. */
export async function listActivity(
  db: Db,
  options: {
    /** The signed-in person: their own changes have no name ("you"). */
    viewerId: string;
    beforeId: number | null;
    actor: ActorFilter;
    limit?: number;
    /** Leave out changes older than this; paging stops there too. */
    since?: Date;
    /** Only changes that touched this card (the card panel's Activity tab). */
    cardId?: string;
  },
): Promise<Result<ActivityPage>> {
  const { data, error } = await db.rpc("activity_feed", {
    // Ask for one extra row: if it comes back, there is an older page.
    p_limit: (options.limit ?? ACTIVITY_PAGE_SIZE) + 1,
    ...(options.beforeId !== null && { p_before_id: options.beforeId }),
    // Yours = made by you yourself; Others = by anyone else (Claude for them too).
    ...(options.actor === "user" && { p_actor: "user" as const, p_who: "me" }),
    ...(options.actor === "others" && { p_who: "others" }),
    ...(options.actor === "claude" && { p_actor: "claude" as const }),
    ...(options.cardId !== undefined && { p_card_id: options.cardId }),
  });
  if (error) return { ok: false, error: friendlyDbError(error) };

  const rows = z.array(feedRowSchema).safeParse(data);
  if (!rows.success) {
    // Only where and what kind of problem, never the values (they may hold card text).
    const issues = rows.error.issues.slice(0, 3).map(({ path, code }) => ({ path: path.join("."), code }));
    console.error("activity_feed returned an unexpected shape", issues);
    return { ok: false, error: friendlyDbError(null) };
  }

  const size = options.limit ?? ACTIVITY_PAGE_SIZE;
  const since = options.since?.getTime() ?? null;
  const all = rows.data.slice(0, size);
  // Rows come newest first, so everything after the first too-old row is too old as well.
  const page = since === null ? all : all.filter((row) => Date.parse(row.created_at) >= since);
  const reachedStart = page.length < all.length;
  const last = page.at(-1);
  const otherIds = [
    ...new Set(page.flatMap((row) => (row.actor_id && row.actor_id !== options.viewerId ? [row.actor_id] : []))),
  ];
  const people = await peopleByIds(db, otherIds);
  return {
    ok: true,
    data: {
      entries: page.map((row) => ({
        txId: String(row.tx_id),
        lastId: row.last_id,
        createdAt: row.created_at,
        actor: row.actor,
        person:
          row.actor_id === options.viewerId
            ? null
            : (people.get(row.actor_id ?? "") ?? { name: null, avatarUrl: null }),
        rowCount: row.row_count,
        undone: row.undone,
        isUndo: row.is_undo,
        canUndo: row.can_undo,
        entityType: row.entity_type,
        action: row.action,
        changedFields: row.changed_fields,
        before: row.before,
        after: row.after,
        boardName: row.board_name,
        cardTitle: row.card_title,
        tagName: row.tag_name,
        fromColumn: row.from_column,
        toColumn: row.to_column,
        fromBoard: row.from_board,
        toBoard: row.to_board,
      })),
      nextBeforeId: !reachedStart && rows.data.length > size && last ? last.last_id : null,
    },
  };
}

/**
 * The id of the most recent (not undone) logged change to an item, as text.
 * Used right after an action to offer "Undo" for exactly that change.
 * Returns null if it cannot be found; the action itself still succeeded.
 */
export async function lastChangeOf(db: Db, entityId: string): Promise<string | null> {
  const { data } = await db
    .from("activity_log")
    .select("tx_id")
    .eq("entity_id", entityId)
    .is("undone_at", null)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? String(data.tx_id) : null;
}

/** Reverses one logged change (see public.undo_operation in the migrations). */
export async function undoChange(db: Db, txId: string): Promise<Result<null>> {
  // Transaction ids fit safely in a JavaScript number (< 2^53).
  const { error } = await db.rpc("undo_operation", { p_tx_id: Number(txId) });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

const statsRowSchema = z.object({
  actor: z.enum(["user", "claude"]),
  changes: z.number(),
  cards_created: z.number(),
  cards_changed: z.number(),
  cards_moved: z.number(),
  checklist_items_added: z.number(),
});

const NO_ACTIVITY: ActivityStats = {
  changes: 0,
  cardsCreated: 0,
  cardsChanged: 0,
  cardsMoved: 0,
  checklistItemsAdded: 0,
};

/** Counts of the last `days` days of changes, for you and for Claude (zeros when there were none). */
export async function getActivityStats(
  db: Db,
  days: number,
): Promise<Result<{ user: ActivityStats; claude: ActivityStats }>> {
  const { data, error } = await db.rpc("activity_stats", { p_days: days });
  if (error) return { ok: false, error: friendlyDbError(error) };
  const rows = z.array(statsRowSchema).safeParse(data);
  if (!rows.success) return { ok: false, error: friendlyDbError(null) };

  const result = { user: NO_ACTIVITY, claude: NO_ACTIVITY };
  for (const row of rows.data) {
    result[row.actor] = {
      changes: row.changes,
      cardsCreated: row.cards_created,
      cardsChanged: row.cards_changed,
      cardsMoved: row.cards_moved,
      checklistItemsAdded: row.checklist_items_added,
    };
  }
  return { ok: true, data: result };
}
