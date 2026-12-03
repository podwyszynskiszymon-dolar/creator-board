"use client";

/* eslint-disable @next/next/no-img-element --
   Photos are private files behind short-lived signed links. next/image would
   fetch and cache them through the image optimizer; plain <img> loads them
   straight from Supabase Storage in the user's own browser. */

import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, Download, FileText, Loader2, Paperclip, Plus, Trash2, X } from "lucide-react";
import { useState, useTransition, type ChangeEvent } from "react";

import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/browser-client";
import { checkPhotoFile, PhotoError, resizePhoto } from "@/lib/resize-photo";
import { formatBytes } from "@/lib/format-bytes";
import { MAX_ATTACHMENTS_PER_CARD, MAX_PDF_BYTES, PHOTO_BUCKET, PHOTO_INPUT_TYPES } from "@/lib/schemas/cards";
import { cn } from "@/lib/utils";
import type { CardFile, CardPhoto } from "@/server/services/cards";

import {
  deletePhotoAction,
  finishPdfUploadAction,
  finishPhotoUploadAction,
  preparePdfUploadAction,
  preparePhotoUploadAction,
} from "../../cards/photo-actions";

/** True when the file starts like a PDF ("%PDF-"), whatever its name says. */
async function looksLikePdf(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  return String.fromCharCode(...head) === "%PDF-";
}

/**
 * Attachments on a card: photos (resized to WebP in the browser; the first is
 * the card's cover on the board) and PDFs (stored as they are, only ever
 * downloaded). Up to 5 together. Removing one is permanent, so it asks first.
 */
export function CardAttachments({ cardId, photos, files }: { cardId: string; photos: CardPhoto[]; files: CardFile[] }) {
  const { t } = useI18n();
  const toast = useToast();
  const [uploading, startUpload] = useTransition();
  const [viewing, setViewing] = useState<number | null>(null);
  const count = photos.length + files.length;
  const canAdd = count < MAX_ATTACHMENTS_PER_CARD;

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = ""; // so picking the same file again still triggers a change
    if (!file) return;
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      const problem = checkPhotoFile(file);
      if (problem) {
        toast({ message: problem, tone: "error" });
        return;
      }
    } else if (file.size > MAX_PDF_BYTES) {
      toast({ message: "A PDF can be at most 10 MB.", tone: "error" });
      return;
    }
    startUpload(async () => {
      const error = isPdf ? await uploadPdf(cardId, file) : await uploadPhoto(cardId, file);
      toast(error ? { message: error, tone: "error" } : { message: isPdf ? "PDF added." : "Photo added.", tone: "default" });
    });
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="attachments-heading">
      <div className="flex items-center gap-2">
        <h3 id="attachments-heading" className="flex flex-1 items-center gap-2 text-sm font-semibold">
          <Paperclip className="size-4 text-muted-foreground" aria-hidden="true" />
          {t.card.attachments}
          <span className="rounded-md bg-muted px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
            {count}/{MAX_ATTACHMENTS_PER_CARD}
          </span>
        </h3>
        {canAdd && (
          // A label around a hidden file input: works with mouse, touch and keyboard.
          <label
            className={cn(
              "inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-card dark:border px-3 text-sm font-medium shadow-panel hover:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-ring",
              uploading && "pointer-events-none opacity-60",
            )}
          >
            {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
            {uploading ? t.card.uploading : t.card.addAttachment}
            <input
              type="file"
              accept={[...PHOTO_INPUT_TYPES, "application/pdf"].join(",")}
              onChange={onPick}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {count > 0 && (
        <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-panel dark:border">
          {photos.map((photo, index) => (
            <AttachmentRow
              key={photo.id}
              id={photo.id}
              name={index === 0 ? t.card.photoCover(index + 1) : t.card.photo(index + 1)}
              detail={t.card.photoDetail}
              preview={
                <button
                  type="button"
                  onClick={() => setViewing(index)}
                  aria-label={t.card.openPhoto(index + 1)}
                  className="group block h-16 w-24 shrink-0 overflow-hidden rounded-lg border bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <img src={photo.thumbUrl} alt="" className="size-full object-cover transition-transform group-hover:scale-105 motion-reduce:transition-none" />
                </button>
              }
            />
          ))}
          {files.map((file) => (
            <AttachmentRow
              key={file.id}
              id={file.id}
              name={file.fileName}
              detail={`${formatBytes(file.sizeBytes)} · PDF`}
              downloadUrl={file.url}
              preview={
                <span className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg border bg-muted">
                  <FileText className="size-6 text-muted-foreground" aria-hidden="true" />
                </span>
              }
            />
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        {t.card.attachmentsHint}
      </p>

      {viewing !== null && photos[viewing] && (
        <PhotoViewer photos={photos} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
      )}
    </section>
  );
}

/** One attachment: preview, name, size, Download (PDFs) and Remove (asks first). */
function AttachmentRow({
  id,
  name,
  detail,
  preview,
  downloadUrl,
}: {
  id: string;
  name: string;
  detail: string;
  preview: React.ReactNode;
  downloadUrl?: string;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const [removing, startRemove] = useTransition();
  const [confirm, setConfirm] = useState(false);

  function remove() {
    startRemove(async () => {
      const result = await deletePhotoAction(id);
      toast(result.error ? { message: result.error, tone: "error" } : { message: t.card.attachmentRemoved(name), tone: "default" });
    });
  }

  return (
    <li className="flex flex-wrap items-center gap-3 p-3">
      {preview}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className="text-xs text-muted-foreground">{detail}</span>
      </span>
      <span className="flex items-center gap-1">
        {confirm ? (
          <>
            <Button variant="destructive" size="sm" disabled={removing} onClick={remove} aria-label={t.card.yesRemoveLabel(name)}>
              {t.card.removeForever}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>
              {t.common.cancel}
            </Button>
          </>
        ) : (
          <>
            {downloadUrl && (
              // A signed link that makes the browser save the file (Content-Disposition: attachment).
              <a
                href={downloadUrl}
                rel="noopener noreferrer"
                aria-label={t.card.download(name)}
                className="flex size-10 items-center justify-center rounded-lg border text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Download className="size-4" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setConfirm(true)}
              aria-label={t.card.removeName(name)}
              className="flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </>
        )}
      </span>
    </li>
  );
}

/** Check the file, get an upload token, upload, then record it. Returns an error message or null. */
async function uploadPdf(cardId: string, file: File): Promise<string | null> {
  try {
    if (!(await looksLikePdf(file))) return "That file is not a PDF.";
    const prepared = await preparePdfUploadAction(cardId);
    if (prepared.error !== null) return prepared.error;
    const { upload } = prepared;
    const uploaded = await createSupabaseBrowserClient()
      .storage.from(PHOTO_BUCKET)
      .uploadToSignedUrl(upload.path, upload.token, file, { contentType: "application/pdf" });
    // Finishing still runs after a failed upload: the server notices the missing file and cleans up.
    const finished = await finishPdfUploadAction({ cardId, fileId: upload.fileId, fileName: file.name });
    if (uploaded.error) return "The upload did not finish. Try again.";
    return finished.error;
  } catch {
    return "Could not add the PDF.";
  }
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
  const { t } = useI18n();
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
              {t.card.photoOf(index + 1, photos.length)}
              {index === 0 && t.card.coverSuffix}
            </Dialog.Title>
            {confirm ? (
              <>
                <Button variant="destructive" size="sm" disabled={removing} onClick={remove}>
                  {t.card.yesRemoveForever}
                </Button>
                <Button variant="ghost" size="sm" className="text-white hover:bg-white/10" onClick={() => setConfirm(false)}>
                  {t.common.cancel}
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" className="text-white hover:bg-white/10" onClick={() => setConfirm(true)}>
                <Trash2 aria-hidden="true" /> {t.card.removeMenu}
              </Button>
            )}
            <Dialog.Close
              aria-label={t.card.closePhoto}
              className="flex size-10 items-center justify-center rounded-md text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </header>
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 pt-0">
            <img
              src={photo.url}
              alt={t.card.photo(index + 1)}
              width={photo.width}
              height={photo.height}
              className="max-h-full max-w-full rounded-md object-contain"
            />
            {photos.length > 1 && (
              <>
                <button type="button" aria-label={t.card.previousPhoto} onClick={() => go(-1)} className={cn(navButton, "left-3")}>
                  <ChevronLeft className="size-5" aria-hidden="true" />
                </button>
                <button type="button" aria-label={t.card.nextPhoto} onClick={() => go(1)} className={cn(navButton, "right-3")}>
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
