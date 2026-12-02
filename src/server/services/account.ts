import "server-only";

import { PHOTO_BUCKET } from "@/lib/schemas/cards";
import { AVATAR_BUCKET } from "@/lib/schemas/profile";
import { createAdminClient } from "@/server/db/admin-client";
import type { Result } from "@/server/errors";

import type { Db } from "./boards";

/**
 * Deleting an account, in an order that can never leave half a user behind:
 *
 * 1. Photo files: Supabase refuses to delete a user who still owns Storage
 *    files, and files are not database rows, so cascades cannot remove them.
 *    They are removed with the user's OWN client (storage policies allow
 *    deleting files in your own folder only), and the folder is checked again.
 *    If anything is left, we stop here: nothing else has been deleted yet.
 * 2. The login account, with the admin client (only an admin may delete one).
 *    Every table row the user owns is then removed by the database itself
 *    (foreign keys "on delete cascade" from auth.users; tested in tests/db).
 */

const LIST_LIMIT = 1000;
const REMOVE_BATCH = 100;

/** Every file path in the user's photo folder: <userId>/<cardId>/<file>. */
async function photoFilesOfUser(db: Db, userId: string): Promise<Result<string[]>> {
  const bucket = db.storage.from(PHOTO_BUCKET);
  const paths: string[] = [];

  // Reads one folder level completely, page by page.
  async function listAll(folder: string) {
    const items: { name: string; id: string | null }[] = [];
    for (let offset = 0; ; offset += LIST_LIMIT) {
      const { data, error } = await bucket.list(folder, { limit: LIST_LIMIT, offset });
      if (error) return null;
      items.push(...data);
      if (data.length < LIST_LIMIT) return items;
    }
  }

  const cardFolders = await listAll(userId);
  if (cardFolders === null) return { ok: false, error: "Could not read your photo files. Try again." };
  for (const entry of cardFolders) {
    // Folders have no id; files directly in the user folder are not expected, but count them too.
    if (entry.id !== null) {
      paths.push(`${userId}/${entry.name}`);
      continue;
    }
    const files = await listAll(`${userId}/${entry.name}`);
    if (files === null) return { ok: false, error: "Could not read your photo files. Try again." };
    for (const file of files) if (file.id !== null) paths.push(`${userId}/${entry.name}/${file.name}`);
  }
  return { ok: true, data: paths };
}

/** Removes every photo file of the user and checks that none is left. */
export async function removeAllPhotoFiles(db: Db, userId: string): Promise<Result<null>> {
  const found = await photoFilesOfUser(db, userId);
  if (!found.ok) return found;

  for (let start = 0; start < found.data.length; start += REMOVE_BATCH) {
    const { error } = await db.storage.from(PHOTO_BUCKET).remove(found.data.slice(start, start + REMOVE_BATCH));
    if (error) {
      console.error("account deletion: photo files not removed", { userId, reason: error.message });
      return { ok: false, error: "Could not delete your photo files. Nothing was deleted; try again." };
    }
  }

  const left = await photoFilesOfUser(db, userId);
  if (!left.ok) return left;
  if (left.data.length > 0) {
    console.error("account deletion: photo files still present", { userId, count: left.data.length });
    return { ok: false, error: "Could not delete all your photo files. Try again." };
  }
  return { ok: true, data: null };
}

/** Steps 1 and 2 above. The caller has already checked the password (and code). */
export async function deleteAccount(db: Db, userId: string): Promise<Result<null>> {
  const files = await removeAllPhotoFiles(db, userId);
  if (!files.ok) return files;

  // The profile photo (if any) lives in its own bucket.
  const avatars = db.storage.from(AVATAR_BUCKET);
  const { data: avatarFiles } = await avatars.list(userId);
  const avatarPaths = (avatarFiles ?? []).map((file) => `${userId}/${file.name}`);
  if (avatarPaths.length > 0) {
    const { error: avatarError } = await avatars.remove(avatarPaths);
    if (avatarError) {
      console.error("account deletion: profile photo not removed", { userId, reason: avatarError.message });
      return { ok: false, error: "Could not delete your profile photo. Nothing was deleted; try again." };
    }
  }

  const { error } = await createAdminClient().auth.admin.deleteUser(userId);
  if (error) {
    console.error("account deletion: deleteUser failed", { userId, status: error.status, code: error.code });
    return { ok: false, error: "Could not delete your account. Try again." };
  }
  console.info("account deleted", { userId });
  return { ok: true, data: null };
}
