import "server-only";

import { buildExport, type ActivityRow, type CardRow } from "@/lib/export-data";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/**
 * Reads everything the user owns for "Download my data". Runs as the signed-in
 * user, so row-level security limits every query to their own rows.
 */

/** Supabase returns at most 1,000 rows per request, so bigger lists are read in pages. */
const PAGE = 1000;

/** History older than this is deleted every night (migration 15); same window here. */
const HISTORY_DAYS = 30;

async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>,
): Promise<Result<T[]>> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return { ok: false, error: friendlyDbError(error) };
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return { ok: true, data: rows };
  }
}

// One string literal (not joined with +), so Supabase's types can check the selected columns.
const CARD_FIELDS =
  "id, board_id, column_id, title, description, priority, due_date, estimate_minutes, blocked_reason, position, archived_at, created_at, updated_at, card_tags!card_tags_card_id_board_id_fkey(tag_id), checklist_items(text, done, position), card_links(url, label, position), card_attachments(path, size_bytes, width, height, created_at, position), time_entries(source, started_at, ended_at, note)";

export async function exportUserData(
  db: Db,
  user: { id: string; email: string | null },
): Promise<Result<ReturnType<typeof buildExport>>> {
  const [profile, boards] = await Promise.all([
    db.from("profiles").select("theme_mode, accent_color").eq("id", user.id).maybeSingle(),
    db
      .from("boards")
      .select("id, name, color, icon, position, archived_at, created_at, board_columns(id, name, color, position), tags(id, name, color)")
      .order("position"),
  ]);
  if (profile.error) return { ok: false, error: friendlyDbError(profile.error) };
  if (boards.error) return { ok: false, error: friendlyDbError(boards.error) };

  // Cards board by board (and the inbox), each read in pages, with archived cards too.
  const cardLists = await Promise.all([
    ...boards.data.map((board) =>
      readAll<CardRow>((from, to) =>
        db.from("cards").select(CARD_FIELDS).eq("board_id", board.id).order("position").order("id").range(from, to),
      ),
    ),
    readAll<CardRow>((from, to) =>
      db.from("cards").select(CARD_FIELDS).is("board_id", null).order("position").order("id").range(from, to),
    ),
  ]);
  const cards: CardRow[] = [];
  for (const list of cardLists) {
    if (!list.ok) return list;
    cards.push(...list.data);
  }

  const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString();
  const activity = await readAll<ActivityRow>((from, to) =>
    db
      .from("activity_log")
      .select("tx_id, created_at, actor, action, entity_type, entity_id, before, after, undone_at")
      .gte("created_at", since)
      .order("id")
      .range(from, to),
  );
  if (!activity.ok) return activity;

  return {
    ok: true,
    data: buildExport({
      email: user.email,
      profile: profile.data,
      boards: boards.data,
      cards,
      activity: activity.data,
      exportedAt: new Date().toISOString(),
    }),
  };
}
