"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { deleteAllArchived, type DeletedCounts } from "@/server/services/archive";

export type DeleteAllResult = { error: string | null; deleted?: DeletedCounts };

/**
 * "Delete all" in the Archive: everything the signed-in person owns there, for
 * good. Takes no input, so there is nothing to validate; who is asking comes
 * from the session, and the database checks it again (delete_all_archived).
 */
export async function deleteAllArchivedAction(): Promise<DeleteAllResult> {
  const user = await requireUser();
  const db = await createSupabaseServerClient();
  const result = await deleteAllArchived(db, user.id);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  // No undoTx: a permanent delete cannot be undone.
  return { error: null, deleted: result.data };
}
