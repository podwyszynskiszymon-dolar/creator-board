import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";

/**
 * Colour helpers for the palette (tokens --pal-<name>, --pal-<name>-soft and
 * --pal-<name>-text in src/app/globals.css). Tailwind only ships classes it
 * can find written out in full, so every combination is listed literally
 * (no string building like `bg-pal-${color}`). Light and dark values live in
 * the tokens, so one class works in both themes.
 *
 * Since the 2026-12 redesign colour is used sparingly: a dot next to a name
 * and a thin bar on the edge of a card or row. No tinted tiles or gradients.
 * The solid dot colour lives in DOT_COLOR (src/components/board-icon.tsx).
 */

export function asPaletteColor(value: string | null | undefined): PaletteColor | null {
  return value && (PALETTE as readonly string[]).includes(value) ? (value as PaletteColor) : null;
}

/** Every column has the same calm surface; its colour shows as the dot in its header. */
export const COLUMN_SURFACE = "bg-foreground/4 dark:bg-white/3";

/**
 * A card in the done column (see doneColumnId): faded and grey, so open work stands out.
 * It comes back to full colour on hover or keyboard focus, so it is still easy to read.
 */
export const DONE_FADE =
  "opacity-60 grayscale transition-[opacity,filter] duration-200 hover:opacity-100 hover:grayscale-0 focus-within:opacity-100 focus-within:grayscale-0 motion-reduce:transition-none";

/** A row in a colored column: a thin bar in the column color on the left (list and timeline views). */
export const ROW_ACCENT: Record<PaletteColor, string> = {
  slate: "border-l-[3px] border-l-pal-slate",
  red: "border-l-[3px] border-l-pal-red",
  orange: "border-l-[3px] border-l-pal-orange",
  amber: "border-l-[3px] border-l-pal-amber",
  green: "border-l-[3px] border-l-pal-green",
  teal: "border-l-[3px] border-l-pal-teal",
  blue: "border-l-[3px] border-l-pal-blue",
  indigo: "border-l-[3px] border-l-pal-indigo",
  violet: "border-l-[3px] border-l-pal-violet",
  pink: "border-l-[3px] border-l-pal-pink",
};
