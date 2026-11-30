import "server-only";

import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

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
