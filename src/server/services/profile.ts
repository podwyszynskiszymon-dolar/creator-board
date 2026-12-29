import "server-only";

import { randomUUID } from "node:crypto";

import { AVATAR_BUCKET } from "@/lib/schemas/profile";
import { themeFromProfile, type Theme } from "@/lib/theme";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/** How long a profile-photo link works. */
const AVATAR_LINK_SECONDS = 60 * 60;

/** What the sidebar and Settings show about the signed-in person. */
export type Profile = { displayName: string | null; avatarUrl: string | null; avatarPath: string | null };

/** The signed-in person's name and photo. The id is needed: people you share a board with are readable too. */
export async function getProfile(db: Db, userId: string): Promise<Result<Profile>> {
  const { data, error } = await db.from("profiles").select("display_name, avatar_path").eq("id", userId).maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  let avatarUrl: string | null = null;
  if (data.avatar_path) {
    const { data: link } = await db.storage.from(AVATAR_BUCKET).createSignedUrl(data.avatar_path, AVATAR_LINK_SECONDS);
    avatarUrl = link?.signedUrl ?? null;
  }
  return { ok: true, data: { displayName: data.display_name, avatarUrl, avatarPath: data.avatar_path } };
}

export async function saveDisplayName(db: Db, userId: string, displayName: string | null): Promise<Result<null>> {
  const { data, error } = await db.from("profiles").update({ display_name: displayName }).eq("id", userId).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}

/**
 * Profile photo, step 1: a one-time upload token for a NEW file name
 * (<user>/avatar-<id>.webp), so an old signed link never shows the new picture.
 */
export async function prepareAvatarUpload(db: Db, userId: string): Promise<Result<{ path: string; token: string }>> {
  const path = `${userId}/avatar-${randomUUID()}.webp`;
  const { data, error } = await db.storage.from(AVATAR_BUCKET).createSignedUploadUrl(path);
  if (error) return { ok: false, error: "Could not start the upload. Try again." };
  return { ok: true, data: { path, token: data.token } };
}

/** Step 2 (after the upload): point the profile at the new file, then remove the old one. */
export async function finishAvatarUpload(db: Db, userId: string, path: string): Promise<Result<null>> {
  const bucket = db.storage.from(AVATAR_BUCKET);
  const name = path.split("/").at(-1) ?? "";
  const { data: files } = await bucket.list(userId, { search: name });
  if (!(files ?? []).some((file) => file.name === name)) {
    return { ok: false, error: "The upload did not finish. Try again." };
  }

  const current = await getProfile(db, userId);
  // The database also checks the path is in the person's own folder (profiles_avatar_path_owner).
  const { error } = await db.from("profiles").update({ avatar_path: path }).eq("id", userId);
  if (error) {
    await bucket.remove([path]);
    return { ok: false, error: friendlyDbError(error) };
  }
  if (current.ok && current.data.avatarPath && current.data.avatarPath !== path) {
    await bucket.remove([current.data.avatarPath]);
  }
  return { ok: true, data: null };
}

/** Removes the profile photo (the letter shows again). */
export async function removeAvatar(db: Db, userId: string): Promise<Result<null>> {
  const current = await getProfile(db, userId);
  if (!current.ok) return current;
  const { error } = await db.from("profiles").update({ avatar_path: null }).eq("id", userId);
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (current.data.avatarPath) await db.storage.from(AVATAR_BUCKET).remove([current.data.avatarPath]);
  return { ok: true, data: null };
}

/** The signed-in user's appearance settings (by id, like getProfile). */
export async function getTheme(db: Db, userId: string): Promise<Result<Theme>> {
  const { data, error } = await db.from("profiles").select("theme_mode, accent_color").eq("id", userId).maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: themeFromProfile(data.theme_mode, data.accent_color) };
}

export async function saveTheme(db: Db, userId: string, theme: Theme): Promise<Result<null>> {
  const { data, error } = await db
    .from("profiles")
    .update({ theme_mode: theme.mode, accent_color: theme.accent })
    .eq("id", userId)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}
