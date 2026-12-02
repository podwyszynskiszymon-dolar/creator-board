import { z } from "zod";

/** Private storage bucket for profile photos (migration 19). */
export const AVATAR_BUCKET = "avatars";

/** Optional name shown in the app; empty means "use the email instead". */
export const displayNameSchema = z
  .string()
  .trim()
  .max(60, "Keep the name under 60 characters.")
  .transform((name) => (name === "" ? null : name));

/** The path prepareAvatarUpload handed out: <user id>/avatar-<uuid>.webp. */
export const avatarPathSchema = z
  .string()
  .regex(/^[0-9a-f-]{36}\/avatar-[0-9a-f-]{36}\.webp$/, "Invalid file.");

/** The name to show for a person: their display name, else the part of the email before "@". */
export function shownName(displayName: string | null, email: string | null): string {
  return displayName ?? email?.split("@")[0] ?? "You";
}
