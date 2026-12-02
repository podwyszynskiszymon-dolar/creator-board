"use server";

import { revalidatePath } from "next/cache";

import { avatarPathSchema, displayNameSchema } from "@/lib/schemas/profile";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { finishAvatarUpload, prepareAvatarUpload, removeAvatar, saveDisplayName } from "@/server/services/profile";

/**
 * Settings -> Account -> Profile. Server Actions are public endpoints: each
 * checks the user and validates its input; the database checks again
 * (row-level security, name length, photo path in the person's own folder).
 */

export type ProfileFormState = { error: string | null; saved?: boolean };

export async function saveNameAction(_previous: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const user = await requireUser();
  const parsed = displayNameSchema.safeParse(formData.get("displayName") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the name." };
  const db = await createSupabaseServerClient();
  const result = await saveDisplayName(db, user.id, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { error: null, saved: true };
}

export async function prepareAvatarAction(): Promise<{ error: string; upload?: undefined } | { error: null; upload: { path: string; token: string } }> {
  const user = await requireUser();
  const db = await createSupabaseServerClient();
  const result = await prepareAvatarUpload(db, user.id);
  if (!result.ok) return { error: result.error };
  return { error: null, upload: result.data };
}

export async function finishAvatarAction(path: string): Promise<{ error: string | null }> {
  const user = await requireUser();
  const parsed = avatarPathSchema.safeParse(path);
  // Only a file in the person's own folder (the database checks this too).
  if (!parsed.success || !parsed.data.startsWith(`${user.id}/`)) return { error: "Invalid file." };
  const db = await createSupabaseServerClient();
  const result = await finishAvatarUpload(db, user.id, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { error: null };
}

export async function removeAvatarAction(): Promise<{ error: string | null }> {
  const user = await requireUser();
  const db = await createSupabaseServerClient();
  const result = await removeAvatar(db, user.id);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { error: null };
}
