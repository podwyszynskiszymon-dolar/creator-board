"use client";

/* eslint-disable @next/next/no-img-element --
   Photos are private files behind short-lived signed links. next/image would
   fetch and cache them through the image optimizer; plain <img> loads them
   straight from Supabase Storage in the user's own browser. */

import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { useState, useTransition, type ChangeEvent } from "react";

import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/browser-client";
import { checkPhotoFile, PhotoError, resizePhoto } from "@/lib/resize-photo";
import { MAX_PHOTOS_PER_CARD, PHOTO_BUCKET, PHOTO_INPUT_TYPES } from "@/lib/schemas/cards";
import { cn } from "@/lib/utils";
import type { CardPhoto } from "@/server/services/cards";

import { deletePhotoAction, finishPhotoUploadAction, preparePhotoUploadAction } from "../../cards/photo-actions";

const TILE =
  "relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/**
 * Photos on a card: up to 3 thumbnails, an "Add photo" tile and a viewer.
 * The first photo is the card's cover on the board.
 */
export function CardPhotos({ cardId, photos }: { cardId: string; photos: CardPhoto[] }) {
  const toast = useToast();
  const [uploading, startUpload] = useTransition();
  const [viewing, setViewing] = useState<number | null>(null);
  const canAdd = photos.length < MAX_PHOTOS_PER_CARD;

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = ""; // so picking the same file again still triggers a change
    if (!file) return;
    const problem = checkPhotoFile(file);
    if (problem) {
      toast({ message: problem, tone: "error" });
      return;
    }
    startUpload(async () => {
      const error = await uploadPhoto(cardId, file);
      toast(error ? { message: error, tone: "error" } : { message: "Photo added.", tone: "default" });
    });
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="photos-heading">
      <h3 id="photos-heading" className="text-xs font-medium text-muted-foreground">
        Photos ({photos.length}/{MAX_PHOTOS_PER_CARD})
      </h3>
      <ul className="grid grid-cols-3 gap-2">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <button
              type="button"
              onClick={() => setViewing(index)}
              aria-label={`Open photo ${index + 1}${index === 0 ? " (cover)" : ""}`}
              className={cn(TILE, "group block w-full")}
            >
              <img
                src={photo.thumbUrl}
                alt=""
                className="size-full object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none"
              />
              {index === 0 && (
                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                  Cover
                </span>
              )}
            </button>
          </li>
        ))}
        {canAdd && (
          <li>
            {/* A label around a hidden file input: works with mouse, touch and keyboard. */}
            <label
              className={cn(
                TILE,
                "flex cursor-pointer flex-col items-center justify-center gap-1 border-dashed bg-transparent text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
                uploading && "pointer-events-none",
              )}
            >
              {uploading ? (
                <>
                  <Loader2 className="size-5 animate-spin" aria-hidden="true" /> Uploading…
                </>
              ) : (
                <>
                  <ImagePlus className="size-5" aria-hidden="true" /> Add photo
                </>
              )}
              <input
                type="file"
                accept={PHOTO_INPUT_TYPES.join(",")}
                onChange={onPick}
                disabled={uploading}
                className="sr-only"
              />
            </label>
          </li>
        )}
      </ul>
      <p className="text-xs text-muted-foreground">JPEG, PNG or WebP up to 5 MB. Location data is removed.</p>

      {viewing !== null && photos[viewing] && (
        <PhotoViewer
          photos={photos}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
        />
      )}
    </section>
  );
}

/** Resize, get upload tokens, upload both files, then record the photo. Returns an error message or null. */
async function uploadPhoto(cardId: string, file: File): Promise<string | null> {
  try {
    const resized = await resizePhoto(file);
    const prepared = await preparePhotoUploadAction(cardId);
    if (prepared.error !== null) return prepared.error;
    const { upload } = prepared;

    const bucket = createSupabaseBrowserClient().storage.from(PHOTO_BUCKET);
    const options = { contentType: "image/webp" };
    const [full, thumb] = await Promise.all([
      bucket.uploadToSignedUrl(upload.full.path, upload.full.token, resized.full, options),
      bucket.uploadToSignedUrl(upload.thumb.path, upload.thumb.token, resized.thumb, options),
    ]);
    // If one failed, finishing still runs: the server notices a missing file and cleans up.
    const finished = await finishPhotoUploadAction({
      cardId,
      photoId: upload.photoId,
      width: resized.width,
      height: resized.height,
      sizeBytes: resized.full.size,
    });
    if (full.error || thumb.error) return "The upload did not finish. Try again.";
    return finished.error;
  } catch (error) {
    // PhotoError messages are written for the user; anything else gets a generic one.
    return error instanceof PhotoError ? error.message : "Could not add the photo.";
  }
}

/** Full-size photo with previous / next (buttons and arrow keys) and remove. */
function PhotoViewer({
  photos,
  index,
  onIndex,
  onClose,
}: {
  photos: CardPhoto[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [removing, startRemove] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const photo = photos[index];
  if (!photo) return null;
  const photoId = photo.id; // captured, so remove() below knows it is defined

  const go = (step: number) => {
    setConfirm(false);
    onIndex((index + step + photos.length) % photos.length);
  };

  function remove() {
    startRemove(async () => {
      const result = await deletePhotoAction(photoId);
      if (result.error) {
        toast({ message: result.error, tone: "error" });
        return;
      }
      toast({ message: "Photo removed.", tone: "default" });
      onClose();
    });
  }

  const navButton =
    "absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white";

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        {/* forceRender: Base UI skips backdrops of dialogs opened inside another dialog. */}
        <Dialog.Backdrop forceRender className="fixed inset-0 z-[60] bg-black/85" />
        <Dialog.Popup
          onKeyDown={(e) => {
            if (photos.length < 2) return;
            if (e.key === "ArrowRight") go(1);
            if (e.key === "ArrowLeft") go(-1);
          }}
          className="fixed inset-0 z-[60] flex flex-col outline-none"
        >
          <header className="flex items-center gap-2 px-4 py-3 text-white">
            <Dialog.Title className="flex-1 text-sm">
              Photo {index + 1} of {photos.length}
              {index === 0 && " · cover"}
            </Dialog.Title>
            {confirm ? (
              <>
                <Button variant="destructive" size="sm" disabled={removing} onClick={remove}>
                  Yes, remove forever
                </Button>
                <Button variant="ghost" size="sm" className="text-white hover:bg-white/10" onClick={() => setConfirm(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" className="text-white hover:bg-white/10" onClick={() => setConfirm(true)}>
                <Trash2 aria-hidden="true" /> Remove…
              </Button>
            )}
            <Dialog.Close
              aria-label="Close photo"
              className="flex size-10 items-center justify-center rounded-md text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </header>
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 pt-0">
            <img
              src={photo.url}
              alt={`Photo ${index + 1}`}
              width={photo.width}
              height={photo.height}
              className="max-h-full max-w-full rounded-md object-contain"
            />
            {photos.length > 1 && (
              <>
                <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className={cn(navButton, "left-3")}>
                  <ChevronLeft className="size-5" aria-hidden="true" />
                </button>
                <button type="button" aria-label="Next photo" onClick={() => go(1)} className={cn(navButton, "right-3")}>
                  <ChevronRight className="size-5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
