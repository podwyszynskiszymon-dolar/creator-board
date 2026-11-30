"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { txIdSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { undoChange } from "@/server/services/activity";

/**
 * "Undo" from a toast message. The database checks that the change belongs
 * to this user and that nothing changed since (otherwise it explains why not).
 */
export async function undoAction(txId: string): Promise<{ error: string | null }> {
  await requireUser();
  const parsed = txIdSchema.safeParse(txId);
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await undoChange(db, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return { error: null };
}

/** Signs out this browser only (other devices stay signed in). */
export async function logout(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
