import { z } from "zod";

/**
 * Appearance settings. The source of truth is the user's profile row in the
 * database; a copy lives in a small cookie so the server can render the right
 * colors on the very first paint (no flash, no inline script).
 */

export const THEME_MODES = ["light", "dark", "system"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

/** Accent colors a profile may hold (a subset of the database palette). Since the 2026-12
 * redesign the app uses one caramel accent and no longer shows a picker. */
export const ACCENTS = ["slate", "blue", "indigo", "violet", "teal", "pink"] as const;
export type Accent = (typeof ACCENTS)[number];

export const themeSchema = z.object({
  mode: z.enum(THEME_MODES),
  accent: z.enum(ACCENTS),
});
export type Theme = z.infer<typeof themeSchema>;

export const DEFAULT_THEME: Theme = { mode: "system", accent: "indigo" };

export const THEME_COOKIE = "cb_theme";

/** Cookie value looks like "dark.indigo". Anything unexpected falls back to the default. */
export function parseThemeCookie(value: string | undefined): Theme {
  const parts = (value ?? "").split(".");
  if (parts.length !== 2) return DEFAULT_THEME;
  const parsed = themeSchema.safeParse({ mode: parts[0], accent: parts[1] });
  return parsed.success ? parsed.data : DEFAULT_THEME;
}

export function serializeTheme(theme: Theme): string {
  return `${theme.mode}.${theme.accent}`;
}

/** Turns profile values (any palette color) into a supported theme. */
export function themeFromProfile(mode: string, accent: string): Theme {
  const parsed = themeSchema.safeParse({ mode, accent });
  if (parsed.success) return parsed.data;
  return {
    mode: z.enum(THEME_MODES).safeParse(mode).data ?? DEFAULT_THEME.mode,
    accent: DEFAULT_THEME.accent,
  };
}
