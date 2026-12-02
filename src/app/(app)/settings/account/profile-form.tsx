"use client";

import { Camera, Loader2, Trash2 } from "lucide-react";
import { useActionState, useTransition, type ChangeEvent } from "react";

import { FormField } from "@/components/form-field";
import { useToast } from "@/components/toast";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseBrowserClient } from "@/lib/browser-client";
import { checkPhotoFile, PhotoError, resizePhoto } from "@/lib/resize-photo";
import { PHOTO_INPUT_TYPES } from "@/lib/schemas/cards";
import { AVATAR_BUCKET } from "@/lib/schemas/profile";

import {
  finishAvatarAction,
  prepareAvatarAction,
  removeAvatarAction,
  saveNameAction,
  type ProfileFormState,
} from "./profile-actions";

/**
 * Profile photo (camera button), display name and the email (read-only: it is
 * the login and changes only through Supabase's own confirmation flow).
 */
export function ProfileForm({
  displayName,
  email,
  avatarUrl,
  shownName,
}: {
  displayName: string | null;
  email: string | null;
  avatarUrl: string | null;
  shownName: string;
}) {
  const toast = useToast();
  const { t } = useI18n();
  const [state, formAction, saving] = useActionState<ProfileFormState, FormData>(saveNameAction, { error: null });
  const [uploading, startUpload] = useTransition();

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const problem = checkPhotoFile(file);
    if (problem) {
      toast({ message: problem, tone: "error" });
      return;
    }
    startUpload(async () => {
      const error = await uploadAvatar(file);
      toast(error ? { message: error, tone: "error" } : { message: t.settings.photoSaved, tone: "default" });
    });
  }

  function remove() {
    startUpload(async () => {
      const result = await removeAvatarAction();
      toast(result.error ? { message: result.error, tone: "error" } : { message: t.settings.photoRemoved, tone: "default" });
    });
  }

  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
      <div className="flex flex-col items-center gap-2">
        <div className="relative">
          <Avatar name={shownName} src={avatarUrl} size="xl" />
          {/* A label around a hidden file input: works with mouse, touch and keyboard. */}
          <label
            className="absolute right-0 bottom-0 flex size-10 cursor-pointer items-center justify-center rounded-full border bg-card text-muted-foreground shadow-sm hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring"
            title={t.settings.changePhoto}
          >
            {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Camera className="size-4" aria-hidden="true" />}
            <span className="sr-only">{t.settings.changePhotoLabel}</span>
            <input type="file" accept={PHOTO_INPUT_TYPES.join(",")} onChange={onPick} disabled={uploading} className="sr-only" />
          </label>
        </div>
        {avatarUrl && (
          <Button variant="ghost" size="sm" disabled={uploading} onClick={remove} className="text-muted-foreground">
            <Trash2 aria-hidden="true" /> {t.settings.removePhoto}
          </Button>
        )}
      </div>

      <form action={formAction} className="flex min-w-0 flex-1 flex-col gap-4">
        <FormField
          name="displayName"
          label={t.settings.fullName}
          defaultValue={displayName ?? ""}
          maxLength={60}
          autoComplete="name"
          placeholder={shownName}
          error={state.error ?? undefined}
        />
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">{t.settings.email}</Label>
          <Input id="email" value={email ?? ""} readOnly disabled />
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? t.common.saving : t.settings.saveName}
          </Button>
          {state.saved && !saving && (
            <span role="status" className="text-sm text-muted-foreground">
              {t.common.saved}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}

/** Resize (600 px WebP, location data removed), upload, then point the profile at it. */
async function uploadAvatar(file: File): Promise<string | null> {
  try {
    const resized = await resizePhoto(file);
    const prepared = await prepareAvatarAction();
    if (prepared.error !== null) return prepared.error;
    const { upload } = prepared;
    const uploaded = await createSupabaseBrowserClient()
      .storage.from(AVATAR_BUCKET)
      .uploadToSignedUrl(upload.path, upload.token, resized.thumb, { contentType: "image/webp" });
    if (uploaded.error) return "The upload did not finish. Try again.";
    const finished = await finishAvatarAction(upload.path);
    return finished.error;
  } catch (error) {
    return error instanceof PhotoError ? error.message : "Could not save the photo.";
  }
}
