"use server";

import { revalidatePath } from "next/cache";

import { idSchema } from "@/lib/schemas/boards";
import { finishPdfSchema, finishPhotoSchema } from "@/lib/schemas/cards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import {
  deletePhoto,
  finishPdfUpload,
  finishUpload,
  preparePdfUpload,
  prepareUpload,
  type PreparedPdfUpload,
  type PreparedUpload,
} from "@/server/services/attachments";

import type { QuickActionResult } from "../boards/actions";

/**
 * Server Actions for card photos. Like every Server Action they are public
 * endpoints: each one checks the user and validates its input, and row-level
 * security plus the storage rules limit everything to the user's own files.
 */

/** Step 1: check the card and the limit, get one-time upload tokens for two exact paths. */
export async function preparePhotoUploadAction(
  cardId: string,
): Promise<{ error: string; upload?: undefined } | { error: null; upload: PreparedUpload }> {
  const user = await requireUser();
  const parsed = idSchema.safeParse(cardId);
  if (!parsed.success) return { error: "Invalid card." };
  const db = await createSupabaseServerClient();
  const result = await prepareUpload(db, user.id, parsed.data);
  if (!result.ok) return { error: result.error };
  return { error: null, upload: result.data };
}

/** Step 3 (after the browser uploaded both files): record the photo on the card. */
export async function finishPhotoUploadAction(input: {
  cardId: string;
  photoId: string;
  width: number;
  height: number;
  sizeBytes: number;
}): Promise<QuickActionResult> {
  const user = await requireUser();
  const parsed = finishPhotoSchema.safeParse(input);
  if (!parsed.success) return { error: "The photo could not be saved." };
  const { cardId, photoId, ...size } = parsed.data;
  const db = await createSupabaseServerClient();
  const result = await finishUpload(db, user.id, cardId, photoId, size);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { error: null };
}

/** Removes a photo for good (files and record). Not undoable, so the UI asks first. */
export async function deletePhotoAction(photoId: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(photoId);
  if (!parsed.success) return { error: "Invalid photo." };
  const db = await createSupabaseServerClient();
  const result = await deletePhoto(db, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { error: null };
}

/** PDF step 1: check the card and the limit, get a one-time upload token for one exact path. */
export async function preparePdfUploadAction(
  cardId: string,
): Promise<{ error: string; upload?: undefined } | { error: null; upload: PreparedPdfUpload }> {
  const user = await requireUser();
  const parsed = idSchema.safeParse(cardId);
  if (!parsed.success) return { error: "Invalid card." };
  const db = await createSupabaseServerClient();
  const result = await preparePdfUpload(db, user.id, parsed.data);
  if (!result.ok) return { error: result.error };
  return { error: null, upload: result.data };
}

/** PDF step 3 (after the browser uploaded it): record it on the card. The database checks the real file. */
export async function finishPdfUploadAction(input: {
  cardId: string;
  fileId: string;
  fileName: string;
}): Promise<QuickActionResult> {
  const user = await requireUser();
  const parsed = finishPdfSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "The file could not be saved." };
  const db = await createSupabaseServerClient();
  const result = await finishPdfUpload(db, user.id, parsed.data.cardId, parsed.data.fileId, parsed.data.fileName);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { error: null };
}
