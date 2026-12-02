"use server";

import { revalidatePath } from "next/cache";

import { themeSchema } from "@/lib/theme";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { saveTheme } from "@/server/services/profile";
import { setThemeCookie } from "@/server/preference-cookies";

export type AppearanceState = { error: string | null; saved: boolean };

/** Saves the theme to the profile (all devices) and to this browser's cookie. */
export async function saveAppearance(_previous: AppearanceState, formData: FormData): Promise<AppearanceState> {
  const user = await requireUser();
  const parsed = themeSchema.safeParse({ mode: formData.get("mode"), accent: formData.get("accent") });
  if (!parsed.success) return { error: "Pick a theme and an accent color.", saved: false };

  const db = await createSupabaseServerClient();
  const result = await saveTheme(db, user.id, parsed.data);
  if (!result.ok) return { error: result.error, saved: false };

  await setThemeCookie(parsed.data);
  // Re-render every page so <html data-theme> picks up the new cookie.
  revalidatePath("/", "layout");
  return { error: null, saved: true };
}
