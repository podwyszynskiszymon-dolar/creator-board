import "server-only";

import { randomUUID } from "node:crypto";

import { MAX_ATTACHMENTS_PER_CARD, PHOTO_BUCKET } from "@/lib/schemas/cards";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/**
 * Card photos (max 3 per card) in the private "card-photos" storage bucket.
 *
 * Upload flow (large files never pass through our server):
 * 1. prepareUpload: checks the card and the limit, decides the exact file
 *    paths (<user>/<card>/<photo>.webp + _thumb.webp) and returns one-time
 *    signed upload tokens for exactly those paths.
 * 2. The browser uploads both WebP files straight to Supabase Storage.
 * 3. finishUpload: checks that both files really exist, then records them.
 * Viewing uses signed links that expire after an hour.
 */

const LINK_SECONDS = 60 * 60;

function pathsFor(userId: string, cardId: string, photoId: string) {
  const base = `${userId}/${cardId}/${photoId}`;
  return { path: `${base}.webp`, thumbPath: `${base}_thumb.webp` };
}

export type PreparedUpload = {
  photoId: string;
  full: { path: string; token: string };
  thumb: { path: string; token: string };
};

/**
 * The owner of a card the caller can see. Files live in the CARD OWNER's
 * folder (<owner>/<card>/...), also when an editor of a shared board adds
 * them; storage rules and the table check that this is so.
 */
async function ownerOf(db: Db, cardId: string): Promise<Result<string>> {
  const { data: card, error } = await db.from("cards").select("user_id").eq("id", cardId).maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!card) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: card.user_id };
}

/** The card exists for this user and has room for one more attachment. Returns its owner. */
async function checkRoom(db: Db, cardId: string): Promise<Result<string>> {
  const { data: card, error: cardError } = await db.from("cards").select("user_id").eq("id", cardId).maybeSingle();
  if (cardError) return { ok: false, error: friendlyDbError(cardError) };
  if (!card) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };

  const { count, error: countError } = await db
    .from("card_attachments")
    .select("id", { count: "exact", head: true })
    .eq("card_id", cardId);
  if (countError) return { ok: false, error: friendlyDbError(countError) };
  if ((count ?? 0) >= MAX_ATTACHMENTS_PER_CARD) {
    return { ok: false, error: `A card can have at most ${MAX_ATTACHMENTS_PER_CARD} attachments.` };
  }
  return { ok: true, data: card.user_id };
}

export async function prepareUpload(db: Db, cardId: string): Promise<Result<PreparedUpload>> {
  const room = await checkRoom(db, cardId);
  if (!room.ok) return room;
  const userId = room.data;

  const photoId = randomUUID();
  const { path, thumbPath } = pathsFor(userId, cardId, photoId);
  const bucket = db.storage.from(PHOTO_BUCKET);
  const [full, thumb] = await Promise.all([bucket.createSignedUploadUrl(path), bucket.createSignedUploadUrl(thumbPath)]);
  if (full.error || thumb.error) return { ok: false, error: "Could not start the upload. Try again." };

  return {
    ok: true,
    data: { photoId, full: { path, token: full.data.token }, thumb: { path: thumbPath, token: thumb.data.token } },
  };
}

export async function finishUpload(
  db: Db,
  cardId: string,
  photoId: string,
  size: { width: number; height: number; sizeBytes: number },
): Promise<Result<{ id: string }>> {
  const owner = await ownerOf(db, cardId);
  if (!owner.ok) return owner;
  const userId = owner.data;
  const { path, thumbPath } = pathsFor(userId, cardId, photoId);
  const bucket = db.storage.from(PHOTO_BUCKET);

  // Both files must really be there (the browser could have stopped halfway).
  const { data: files, error: listError } = await bucket.list(`${userId}/${cardId}`, { search: photoId });
  const names = new Set((files ?? []).map((file) => file.name));
  if (listError || !names.has(`${photoId}.webp`) || !names.has(`${photoId}_thumb.webp`)) {
    await bucket.remove([path, thumbPath]);
    return { ok: false, error: "The upload did not finish. Try again." };
  }

  const { data: last } = await db
    .from("card_attachments")
    .select("position")
    .eq("card_id", cardId)
    .order("position", { ascending: false })
    .limit(1);

  const { data, error } = await db
    .from("card_attachments")
    .insert({
      id: photoId,
      card_id: cardId,
      path,
      thumb_path: thumbPath,
      width: size.width,
      height: size.height,
      size_bytes: size.sizeBytes,
      position: (last?.[0]?.position ?? 0) + 1000,
    })
    .select("id")
    .single();
  if (error) {
    // Do not leave orphaned files behind (e.g. limit reached meanwhile).
    await bucket.remove([path, thumbPath]);
    return { ok: false, error: friendlyDbError(error) };
  }
  return { ok: true, data };
}

/** Signed, short-lived links for private files; unknown paths are simply missing. */
export async function signedUrls(db: Db, paths: string[]): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  if (paths.length === 0) return links;
  const { data } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(paths, LINK_SECONDS);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) links.set(item.path, item.signedUrl);
  }
  return links;
}

/** Removes one photo: the files first, then the record. Cannot be undone. */
export async function deletePhoto(db: Db, photoId: string): Promise<Result<null>> {
  const { data: photo, error } = await db
    .from("card_attachments")
    .select("id, path, thumb_path")
    .eq("id", photoId)
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!photo) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };

  const { error: storageError } = await db.storage.from(PHOTO_BUCKET).remove(photo.thumb_path ? [photo.path, photo.thumb_path] : [photo.path]);
  if (storageError) return { ok: false, error: "Could not remove the photo. Try again." };

  const { error: deleteError } = await db.from("card_attachments").delete().eq("id", photoId);
  if (deleteError) return { ok: false, error: friendlyDbError(deleteError) };
  return { ok: true, data: null };
}

/*
 * Permanent deletes: the photo ROWS go with their card (foreign key cascade),
 * but the FILES are not part of the database. So: collect the file paths
 * first, delete in the database, and only then remove the files, so a failed
 * delete never leaves a card pointing at missing files.
 */

type PhotoRow = { path: string; thumb_path: string | null };
const toPaths = (rows: PhotoRow[] | null) =>
  (rows ?? []).flatMap((photo) => (photo.thumb_path ? [photo.path, photo.thumb_path] : [photo.path]));

export async function photoFilesOfCard(db: Db, cardId: string): Promise<string[]> {
  const { data } = await db.from("card_attachments").select("path, thumb_path").eq("card_id", cardId);
  return toPaths(data);
}

/** All photo files of a board's cards (archived cards included). */
export async function photoFilesOfBoard(db: Db, boardId: string): Promise<string[]> {
  const { data } = await db.from("card_attachments").select("path, thumb_path, cards!inner(board_id)").eq("cards.board_id", boardId);
  return toPaths(data);
}

const REMOVE_BATCH = 100;

/** Best effort: a file that fails to go is logged (path only), not shown to the user. */
export async function removePhotoFiles(db: Db, paths: string[]): Promise<void> {
  for (let start = 0; start < paths.length; start += REMOVE_BATCH) {
    const { error } = await db.storage.from(PHOTO_BUCKET).remove(paths.slice(start, start + REMOVE_BATCH));
    if (error) console.error("photo files not removed", { count: paths.length, reason: error.message });
  }
}

// --- PDFs -------------------------------------------------------------------------
// Same three steps as photos, with one file and no resizing. The file is stored
// as <user>/<card>/<id>.pdf; its original name is only kept in the table, so a
// name can never point anywhere else in storage.

function pdfPath(userId: string, cardId: string, fileId: string) {
  return `${userId}/${cardId}/${fileId}.pdf`;
}

export type PreparedPdfUpload = { fileId: string; path: string; token: string };

export async function preparePdfUpload(db: Db, cardId: string): Promise<Result<PreparedPdfUpload>> {
  const room = await checkRoom(db, cardId);
  if (!room.ok) return room;
  const userId = room.data;

  const fileId = randomUUID();
  const path = pdfPath(userId, cardId, fileId);
  const { data, error } = await db.storage.from(PHOTO_BUCKET).createSignedUploadUrl(path);
  if (error) return { ok: false, error: "Could not start the upload. Try again." };
  return { ok: true, data: { fileId, path, token: data.token } };
}

export async function finishPdfUpload(
  db: Db,
  cardId: string,
  fileId: string,
  fileName: string,
): Promise<Result<{ id: string }>> {
  const owner = await ownerOf(db, cardId);
  if (!owner.ok) return owner;
  const userId = owner.data;
  const path = pdfPath(userId, cardId, fileId);
  const { data: last } = await db
    .from("card_attachments")
    .select("position")
    .eq("card_id", cardId)
    .order("position", { ascending: false })
    .limit(1);

  // The database checks that the file really exists and records its real size
  // (size_bytes here is a placeholder the trigger replaces).
  const { data, error } = await db
    .from("card_attachments")
    .insert({
      id: fileId,
      card_id: cardId,
      kind: "pdf",
      path,
      file_name: fileName,
      size_bytes: 1,
      position: (last?.[0]?.position ?? 0) + 1000,
    })
    .select("id")
    .single();
  if (error) {
    // Do not leave an orphaned file behind (limit reached, upload missing…).
    await db.storage.from(PHOTO_BUCKET).remove([path]);
    return { ok: false, error: friendlyDbError(error) };
  }
  return { ok: true, data };
}

/**
 * Short-lived links that DOWNLOAD a PDF under its original name (the browser
 * saves it instead of opening it inside our page). One request per file;
 * a card has at most 5.
 */
export async function downloadUrls(db: Db, files: { path: string; fileName: string }[]): Promise<Map<string, string>> {
  const bucket = db.storage.from(PHOTO_BUCKET);
  const results = await Promise.all(
    files.map(async (file) => {
      const { data } = await bucket.createSignedUrl(file.path, LINK_SECONDS, { download: file.fileName });
      return [file.path, data?.signedUrl] as const;
    }),
  );
  return new Map(results.flatMap(([path, url]) => (url ? [[path, url] as [string, string]] : [])));
}

/** How many bytes of files the signed-in person stores (Settings -> Account). */
export async function storageUsed(db: Db): Promise<Result<number>> {
  const { data, error } = await db.rpc("storage_used");
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: Number(data ?? 0) };
}
