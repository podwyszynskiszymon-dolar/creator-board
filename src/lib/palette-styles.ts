import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";
import type { Priority } from "@/lib/schemas/cards";

/**
 * Colour classes for the palette (tokens --pal-<name>, --pal-<name>-soft and
 * --pal-<name>-text in src/app/globals.css). Tailwind only ships classes it
 * can find written out in full, so every combination is listed literally here
 * (no string building like `bg-pal-${color}`). Light and dark values live in
 * the tokens, so one class works in both themes.
 */

export function asPaletteColor(value: string | null | undefined): PaletteColor | null {
  return value && (PALETTE as readonly string[]).includes(value) ? (value as PaletteColor) : null;
}

/** Column background + border tint. */
export const COLUMN_TINT: Record<PaletteColor, string> = {
  slate: "bg-pal-slate-soft/55 border-pal-slate/15",
  red: "bg-pal-red-soft/55 border-pal-red/15",
  orange: "bg-pal-orange-soft/55 border-pal-orange/15",
  amber: "bg-pal-amber-soft/55 border-pal-amber/15",
  green: "bg-pal-green-soft/55 border-pal-green/15",
  teal: "bg-pal-teal-soft/55 border-pal-teal/15",
  blue: "bg-pal-blue-soft/55 border-pal-blue/15",
  indigo: "bg-pal-indigo-soft/55 border-pal-indigo/15",
  violet: "bg-pal-violet-soft/55 border-pal-violet/15",
  pink: "bg-pal-pink-soft/55 border-pal-pink/15",
};

/** Neutral column (no color chosen). */
export const COLUMN_NEUTRAL = "bg-muted/60 border-transparent";

/** Small rounded square behind an icon (sidebar, board header, home tiles). */
export const ICON_TILE: Record<PaletteColor, string> = {
  slate: "bg-pal-slate-soft text-pal-slate-text",
  red: "bg-pal-red-soft text-pal-red-text",
  orange: "bg-pal-orange-soft text-pal-orange-text",
  amber: "bg-pal-amber-soft text-pal-amber-text",
  green: "bg-pal-green-soft text-pal-green-text",
  teal: "bg-pal-teal-soft text-pal-teal-text",
  blue: "bg-pal-blue-soft text-pal-blue-text",
  indigo: "bg-pal-indigo-soft text-pal-indigo-text",
  violet: "bg-pal-violet-soft text-pal-violet-text",
  pink: "bg-pal-pink-soft text-pal-pink-text",
};

/** Thin gradient band in a board's color (board header). */
export const COLOR_BAND: Record<PaletteColor, string> = {
  slate: "from-pal-slate via-pal-slate/60 to-transparent",
  red: "from-pal-red via-pal-red/60 to-transparent",
  orange: "from-pal-orange via-pal-orange/60 to-transparent",
  amber: "from-pal-amber via-pal-amber/60 to-transparent",
  green: "from-pal-green via-pal-green/60 to-transparent",
  teal: "from-pal-teal via-pal-teal/60 to-transparent",
  blue: "from-pal-blue via-pal-blue/60 to-transparent",
  indigo: "from-pal-indigo via-pal-indigo/60 to-transparent",
  violet: "from-pal-violet via-pal-violet/60 to-transparent",
  pink: "from-pal-pink via-pal-pink/60 to-transparent",
};

/** Soft gradient wash for a board tile on the home page. */
export const TILE_WASH: Record<PaletteColor, string> = {
  slate: "from-pal-slate-soft hover:border-pal-slate/50",
  red: "from-pal-red-soft hover:border-pal-red/50",
  orange: "from-pal-orange-soft hover:border-pal-orange/50",
  amber: "from-pal-amber-soft hover:border-pal-amber/50",
  green: "from-pal-green-soft hover:border-pal-green/50",
  teal: "from-pal-teal-soft hover:border-pal-teal/50",
  blue: "from-pal-blue-soft hover:border-pal-blue/50",
  indigo: "from-pal-indigo-soft hover:border-pal-indigo/50",
  violet: "from-pal-violet-soft hover:border-pal-violet/50",
  pink: "from-pal-pink-soft hover:border-pal-pink/50",
};

/** Active board in the sidebar: a tint of its own color. */
export const NAV_ACTIVE: Record<PaletteColor, string> = {
  slate: "bg-pal-slate-soft",
  red: "bg-pal-red-soft",
  orange: "bg-pal-orange-soft",
  amber: "bg-pal-amber-soft",
  green: "bg-pal-green-soft",
  teal: "bg-pal-teal-soft",
  blue: "bg-pal-blue-soft",
  indigo: "bg-pal-indigo-soft",
  violet: "bg-pal-violet-soft",
  pink: "bg-pal-pink-soft",
};

/** Colored left edge of a card by priority. */
export const PRIORITY_EDGE: Record<Priority, string> = {
  none: "",
  low: "border-l-4 border-l-pal-blue",
  medium: "border-l-4 border-l-pal-amber",
  high: "border-l-4 border-l-pal-red",
};
