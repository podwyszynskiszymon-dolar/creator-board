import type { ReactNode } from "react";

import { BoardTile } from "@/components/board-icon";

import { asPaletteColor, SOFT_LIGHT } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";

import { ViewSwitch } from "./view-switch";

/**
 * The top of a board: a compact band in a light tint of the board's colour with
 * its icon, name and actions, and the view tabs on the line below.
 */
export function BoardHeader({
  name,
  icon,
  color,
  subtitle,
  actions,
}: {
  name: string;
  icon: string;
  color: string;
  subtitle: string;
  actions: ReactNode;
}) {
  return (
    <header className={cn("flex flex-col gap-3 px-4 pt-4 md:px-8 md:pt-6", SOFT_LIGHT[asPaletteColor(color) ?? "slate"])}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* basis: when the actions do not fit beside the name they wrap under it, instead of squeezing it. */}
        <div className="flex min-w-0 flex-1 basis-36 items-center gap-3 md:basis-64">
          <BoardTile icon={icon} color={color} className="size-11 rounded-xl md:size-13" />
          <div className="min-w-0">
            <h1 className="truncate text-2xl leading-tight font-bold tracking-[-0.035em] md:text-4xl">{name}</h1>
            <p className="truncate text-xs text-foreground/70 md:text-sm">{subtitle}</p>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1">{actions}</div>
      </div>
      <ViewSwitch />
    </header>
  );
}
