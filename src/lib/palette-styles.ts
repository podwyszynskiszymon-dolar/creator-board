import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";
import type { Priority } from "@/lib/schemas/cards";

/**
 * Soft color styles for the "soft color everywhere" look. Tailwind only ships
 * classes it can find written out in full, so every combination is listed
 * literally here (no string building like `bg-${color}-50`).
 *
 * Washes are a low-opacity 500 shade, which reads as a pastel on the light
 * page and as a faint glow on the dark one, so one class works in both themes.
 */

export function asPaletteColor(value: string | null | undefined): PaletteColor | null {
  return value && (PALETTE as readonly string[]).includes(value) ? (value as PaletteColor) : null;
}

/** Column background + border tint. */
export const COLUMN_TINT: Record<PaletteColor, string> = {
  slate: "bg-slate-500/[0.07] border-slate-500/10",
  red: "bg-red-500/[0.06] border-red-500/10",
  orange: "bg-orange-500/[0.06] border-orange-500/10",
  amber: "bg-amber-500/[0.07] border-amber-500/10",
  green: "bg-green-500/[0.06] border-green-500/10",
  teal: "bg-teal-500/[0.06] border-teal-500/10",
  blue: "bg-blue-500/[0.06] border-blue-500/10",
  indigo: "bg-indigo-500/[0.06] border-indigo-500/10",
  violet: "bg-violet-500/[0.06] border-violet-500/10",
  pink: "bg-pink-500/[0.06] border-pink-500/10",
};

/** Neutral column (no color chosen). */
export const COLUMN_NEUTRAL = "bg-muted/60 border-transparent";

/** Small rounded square behind an icon (sidebar, board header, home tiles). */
export const ICON_TILE: Record<PaletteColor, string> = {
  slate: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  red: "bg-red-500/15 text-red-600 dark:text-red-300",
  orange: "bg-orange-500/15 text-orange-600 dark:text-orange-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  green: "bg-green-600/15 text-green-700 dark:text-green-300",
  teal: "bg-teal-600/15 text-teal-700 dark:text-teal-300",
  blue: "bg-blue-500/15 text-blue-600 dark:text-blue-300",
  indigo: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
  violet: "bg-violet-500/15 text-violet-600 dark:text-violet-300",
  pink: "bg-pink-500/15 text-pink-600 dark:text-pink-300",
};

/** Thin gradient band in a board's color (board header). */
export const COLOR_BAND: Record<PaletteColor, string> = {
  slate: "from-slate-500 via-slate-400/60 to-transparent",
  red: "from-red-500 via-red-400/60 to-transparent",
  orange: "from-orange-500 via-orange-400/60 to-transparent",
  amber: "from-amber-500 via-amber-400/60 to-transparent",
  green: "from-green-600 via-green-500/60 to-transparent",
  teal: "from-teal-600 via-teal-500/60 to-transparent",
  blue: "from-blue-500 via-blue-400/60 to-transparent",
  indigo: "from-indigo-500 via-indigo-400/60 to-transparent",
  violet: "from-violet-500 via-violet-400/60 to-transparent",
  pink: "from-pink-500 via-pink-400/60 to-transparent",
};

/** Soft gradient wash for a board tile on the home page. */
export const TILE_WASH: Record<PaletteColor, string> = {
  slate: "from-slate-500/15 hover:border-slate-400/60",
  red: "from-red-500/15 hover:border-red-400/60",
  orange: "from-orange-500/15 hover:border-orange-400/60",
  amber: "from-amber-500/15 hover:border-amber-400/60",
  green: "from-green-600/15 hover:border-green-500/60",
  teal: "from-teal-600/15 hover:border-teal-500/60",
  blue: "from-blue-500/15 hover:border-blue-400/60",
  indigo: "from-indigo-500/15 hover:border-indigo-400/60",
  violet: "from-violet-500/15 hover:border-violet-400/60",
  pink: "from-pink-500/15 hover:border-pink-400/60",
};

/** Active board in the sidebar: a tint of its own color. */
export const NAV_ACTIVE: Record<PaletteColor, string> = {
  slate: "bg-slate-500/12",
  red: "bg-red-500/12",
  orange: "bg-orange-500/12",
  amber: "bg-amber-500/12",
  green: "bg-green-600/12",
  teal: "bg-teal-600/12",
  blue: "bg-blue-500/12",
  indigo: "bg-indigo-500/12",
  violet: "bg-violet-500/12",
  pink: "bg-pink-500/12",
};

/** Colored left edge of a card by priority. */
export const PRIORITY_EDGE: Record<Priority, string> = {
  none: "",
  low: "border-l-4 border-l-blue-500",
  medium: "border-l-4 border-l-amber-500",
  high: "border-l-4 border-l-red-500",
};
