import "server-only";

import type { z } from "zod";

import type { addTimeEntrySchema, editTimeEntrySchema } from "@/lib/schemas/time";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/**
 * Time tracking on cards (migration 25). The database decides who tracked an
 * entry, keeps one running timer per person, caps entries at 24 hours and
 * lets people change only their own entries. Claude only reads them.
 */

export type TimeEntry = {
  id: string;
  /** null when that person's account was deleted. */
  personId: string | null;
  source: "timer" | "manual";
  startedAt: string;
  /** null while the timer runs. */
  endedAt: string | null;
  note: string | null;
};

/** The signed-in person's running timer (shown in the sidebar), if any. */
export type RunningTimer = {
  entryId: string;
  cardId: string;
  cardTitle: string;
  /** null for an inbox card. */
  boardId: string | null;
  startedAt: string;
};

export function toTimeEntry(row: {
  id: string;
  created_by: string | null;
  source: string;
  started_at: string;
  ended_at: string | null;
  note: string | null;
}): TimeEntry {
  return {
    id: row.id,
    personId: row.created_by,
    source: row.source === "manual" ? "manual" : "timer",
    startedAt: row.started_at,
    endedAt: row.ended_at,
    note: row.note,
  };
}

export async function runningTimer(db: Db, viewerId: string): Promise<Result<RunningTimer | null>> {
  const { data, error } = await db
    .from("time_entries")
    .select("id, card_id, started_at, cards!inner(title, board_id)")
    .eq("created_by", viewerId)
    .is("ended_at", null)
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: true, data: null };
  return {
    ok: true,
    data: {
      entryId: data.id,
      cardId: data.card_id,
      cardTitle: data.cards.title,
      boardId: data.cards.board_id,
      startedAt: data.started_at,
    },
  };
}

/** Starts a timer on a card (stopping the person's other timer first). */
export async function startTimer(db: Db, cardId: string): Promise<Result<null>> {
  const { error } = await db.rpc("start_timer", { p_card_id: cardId });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Seconds recorded: 0 when it ran under a minute (dropped), null when none was running. */
export async function stopTimer(db: Db): Promise<Result<number | null>> {
  const { data, error } = await db.rpc("stop_timer");
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function addTimeEntry(db: Db, input: z.output<typeof addTimeEntrySchema>): Promise<Result<null>> {
  const started = Date.parse(input.startedAt);
  const { error } = await db.from("time_entries").insert({
    card_id: input.cardId,
    source: "manual",
    started_at: new Date(started).toISOString(),
    ended_at: new Date(started + input.minutes * 60_000).toISOString(),
    note: input.note,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Changes the length and note of your own stopped entry (its start stays). */
export async function editTimeEntry(db: Db, input: z.output<typeof editTimeEntrySchema>): Promise<Result<null>> {
  const { data: entry, error: readError } = await db
    .from("time_entries")
    .select("started_at")
    .eq("id", input.id)
    .not("ended_at", "is", null)
    .maybeSingle();
  if (readError) return { ok: false, error: friendlyDbError(readError) };
  if (!entry) return { ok: false, error: "You can only change your own entries." };

  const ended = new Date(Date.parse(entry.started_at) + input.minutes * 60_000).toISOString();
  const { data, error } = await db
    .from("time_entries")
    .update({ ended_at: ended, note: input.note })
    .eq("id", input.id)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  // Row-level security hides other people's entries from updates.
  if (data.length === 0) return { ok: false, error: "You can only change your own entries." };
  return { ok: true, data: null };
}

export async function deleteTimeEntry(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db.from("time_entries").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: "You can only change your own entries." };
  return { ok: true, data: null };
}
