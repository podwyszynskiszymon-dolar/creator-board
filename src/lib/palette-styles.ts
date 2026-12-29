import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";

/**
 * Colour helpers for the palette (tokens --pal-<name>, --pal-<name>-soft and
 * --pal-<name>-text in src/app/globals.css). Tailwind only ships classes it
 * can find written out in full, so every combination is listed literally
 * (no string building like `bg-pal-${color}`). Light and dark values live in
 * the tokens, so one class works in both themes.
 *
 * Colour carries meaning: a board owns its header and tile, a column its whole
 * surface, a tag its chip. The solid dot colour lives in DOT_COLOR
 * (src/components/board-icon.tsx).
 */

export function asPaletteColor(value: string | null | undefined): PaletteColor | null {
  return value && (PALETTE as readonly string[]).includes(value) ? (value as PaletteColor) : null;
}

/** A lighter tint of the same colour: columns, a board's header and its dashboard tile. */
export const SOFT_LIGHT: Record<PaletteColor, string> = {
  slate: "bg-pal-slate-soft/50 dark:bg-pal-slate-soft/30",
  red: "bg-pal-red-soft/50 dark:bg-pal-red-soft/30",
  orange: "bg-pal-orange-soft/50 dark:bg-pal-orange-soft/30",
  amber: "bg-pal-amber-soft/50 dark:bg-pal-amber-soft/30",
  green: "bg-pal-green-soft/50 dark:bg-pal-green-soft/30",
  teal: "bg-pal-teal-soft/50 dark:bg-pal-teal-soft/30",
  blue: "bg-pal-blue-soft/50 dark:bg-pal-blue-soft/30",
  indigo: "bg-pal-indigo-soft/50 dark:bg-pal-indigo-soft/30",
  violet: "bg-pal-violet-soft/50 dark:bg-pal-violet-soft/30",
  pink: "bg-pal-pink-soft/50 dark:bg-pal-pink-soft/30",
};

/** A filled chip: soft tint with its readable text colour. */
export const SOFT_TEXT: Record<PaletteColor, string> = {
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

/**
 * A card in the done column (see doneColumnId): faded and grey, so open work stands out.
 * It comes back to full colour on hover or keyboard focus, so it is still easy to read.
 */
export const DONE_FADE =
  "opacity-60 grayscale transition-[opacity,filter] duration-200 hover:opacity-100 hover:grayscale-0 focus-within:opacity-100 focus-within:grayscale-0 motion-reduce:transition-none";

/** Colours for columns that have none of their own, in column order. */
const DEFAULT_ORDER: PaletteColor[] = ["slate", "blue", "amber", "violet", "teal", "pink"];

/**
 * The colour a column is shown in: the one you picked, otherwise a default by
 * its position, with the last ("done") column green. Used by the boards and by
 * the dashboard's bars, so a column looks the same everywhere.
 */
export function shownColumnColor(color: string | null | undefined, index: number, count: number): PaletteColor {
  return asPaletteColor(color) ?? (index === count - 1 ? "green" : (DEFAULT_ORDER[index % DEFAULT_ORDER.length] ?? "slate"));
}
