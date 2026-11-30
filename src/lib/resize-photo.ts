import { MAX_PHOTO_BYTES, MAX_PHOTO_SIDE, PHOTO_INPUT_TYPES } from "@/lib/schemas/cards";

/**
 * Prepares a photo in the browser before upload:
 * - shrinks it so the longest side is at most 2000 px (and a small 600 px copy
 *   for the card tile),
 * - re-draws it on a canvas and saves it as WebP. A canvas keeps only pixels,
 *   so hidden metadata such as GPS location and camera details is dropped.
 */

/** A problem with the photo, in plain words that are safe to show to the user. */
export class PhotoError extends Error {}

const THUMB_SIDE = 600;
const QUALITY = 0.85;

export type ResizedPhoto = {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
};

/** Returns a plain-words problem with the chosen file, or null if it is fine. */
export function checkPhotoFile(file: File): string | null {
  if (!(PHOTO_INPUT_TYPES as readonly string[]).includes(file.type)) {
    return "Choose a JPEG, PNG or WebP photo.";
  }
  if (file.size > MAX_PHOTO_BYTES) return "Photos can be at most 5 MB.";
  return null;
}

export async function resizePhoto(file: File): Promise<ResizedPhoto> {
  // "from-image" turns phone photos the right way up (EXIF orientation).
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const full = await toWebp(bitmap, MAX_PHOTO_SIDE);
    const thumb = await toWebp(bitmap, THUMB_SIDE);
    if (full.blob.size > MAX_PHOTO_BYTES) throw new PhotoError("Photos can be at most 5 MB.");
    return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
  } finally {
    bitmap.close();
  }
}

/** Size that fits inside maxSide x maxSide, never enlarged. */
function fit(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function toWebp(bitmap: ImageBitmap, maxSide: number) {
  const { width, height } = fit(bitmap.width, bitmap.height, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new PhotoError("This browser cannot prepare photos.");
  context.drawImage(bitmap, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", QUALITY));
  // Some browsers silently fall back to PNG; the storage bucket accepts WebP only.
  if (!blob || blob.type !== "image/webp") {
    throw new PhotoError("This browser cannot convert photos to WebP. Try Chrome, Edge or Firefox.");
  }
  return { blob, width, height };
}
