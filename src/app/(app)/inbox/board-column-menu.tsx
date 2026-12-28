"use client";

import { Menu } from "@base-ui/react/menu";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { DOT_COLOR } from "@/components/board-icon";
import { POPUP } from "@/components/ui/menu-styles";
import { asPaletteColor } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";

/** A board an inbox card can move to, with its columns in order. */
export type BoardTarget = { id: string; name: string; color: string; columns: { id: string; name: string }[] };
export type PickedTarget = { board: BoardTarget; column: BoardTarget["columns"][number] };

const ITEM =
  "flex min-h-10 cursor-pointer items-center gap-2 rounded-xl px-2 text-sm outline-none select-none data-highlighted:bg-muted data-popup-open:bg-muted md:min-h-9";

/**
 * "Move to…": a menu of boards; each board opens a sub-menu of its columns.
 * Used by one inbox card, by the "select many" bar and by process mode.
 * Works with mouse, touch (tap a board to open its columns) and keyboard
 * (arrow keys; → opens a board's columns).
 */
export function BoardColumnMenu({
  boards,
  onPick,
  trigger,
  triggerClassName,
  label,
  disabled = false,
  open,
  onOpenChange,
}: {
  boards: BoardTarget[];
  onPick: (target: PickedTarget) => void;
  /** What the button shows. */
  trigger: ReactNode;
  triggerClassName: string;
  /** Read by screen readers (e.g. "Move card Boss fight to a board"). */
  label: string;
  disabled?: boolean;
  /** Optional: control opening from outside (process mode's "M" shortcut). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <Menu.Root open={open} onOpenChange={onOpenChange}>
      <Menu.Trigger disabled={disabled} aria-label={label} className={triggerClassName}>
        {trigger}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} align="start" className="z-50 outline-none">
          <Menu.Popup className={cn(POPUP, "max-h-80 w-60 overflow-y-auto")}>
            {boards.map((board) => {
              const color = asPaletteColor(board.color);
              return (
                <Menu.SubmenuRoot key={board.id}>
                  <Menu.SubmenuTrigger className={ITEM}>
                    <span
                      aria-hidden="true"
                      className={cn("size-2.5 shrink-0 rounded-full", color ? DOT_COLOR[color] : "bg-muted-foreground/40")}
                    />
                    <span className="min-w-0 flex-1 truncate">{board.name}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner sideOffset={4} alignOffset={-4} className="z-50 outline-none">
                      <Menu.Popup className={cn(POPUP, "max-h-80 w-52 overflow-y-auto")}>
                        {board.columns.map((column) => (
                          <Menu.Item key={column.id} className={ITEM} onClick={() => onPick({ board, column })}>
                            <span className="truncate">{column.name}</span>
                          </Menu.Item>
                        ))}
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
