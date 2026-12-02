"use server";

import { revalidatePath } from "next/cache";

import { LANGUAGE_CHOICES } from "@/i18n/locales";
import { themeSchema } from "@/lib/theme";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { saveTheme } from "@/server/services/profile";
import { setLanguageCookie, setThemeCookie } from "@/server/preference-cookies";

export type AppearanceState = { error: string | null; saved: boolean };

/** Saves the theme to the profile (all devices) and this browser's cookie; the language to this browser only. */
export async function saveAppearance(_previous: AppearanceState, formData: FormData): Promise<AppearanceState> {
  const user = await requireUser();
  const parsed = themeSchema.safeParse({ mode: formData.get("mode"), accent: formData.get("accent") });
  const language = LANGUAGE_CHOICES.find((choice) => choice === formData.get("language"));
  if (!parsed.success || !language) return { error: "Pick a theme, an accent color and a language.", saved: false };

  const db = await createSupabaseServerClient();
  const result = await saveTheme(db, user.id, parsed.data);
  if (!result.ok) return { error: result.error, saved: false };

  await setThemeCookie(parsed.data);
  await setLanguageCookie(language);
  // Re-render every page so <html data-theme> and <html lang> pick up the new cookies.
  revalidatePath("/", "layout");
  return { error: null, saved: true };
}
