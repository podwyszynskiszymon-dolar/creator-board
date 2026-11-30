import "server-only";

import { themeFromProfile, type Theme } from "@/lib/theme";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/** The signed-in user's appearance settings (row-level security returns only their profile). */
export async function getTheme(db: Db): Promise<Result<Theme>> {
  const { data, error } = await db.from("profiles").select("theme_mode, accent_color").maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: themeFromProfile(data.theme_mode, data.accent_color) };
}

export async function saveTheme(db: Db, userId: string, theme: Theme): Promise<Result<null>> {
  const { data, error } = await db
    .from("profiles")
    .update({ theme_mode: theme.mode, accent_color: theme.accent })
    .eq("id", userId)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}
