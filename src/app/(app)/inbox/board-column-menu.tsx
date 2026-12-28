"use client";

import type { ReactNode } from "react";

import { DOT_COLOR } from "@/components/board-icon";
import * as Menu from "@/components/ui/menu";
import { asPaletteColor } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";

/** A board an inbox card can move to, with its columns in order. */
export type BoardTarget = { id: string; name: string; color: string; columns: { id: string; name: string }[] };
export type PickedTarget = { board: BoardTarget; column: BoardTarget["columns"][number] };

/** Long lists scroll inside the menu instead of filling the screen. */
const SHORT = "max-h-[min(20rem,var(--available-height))]";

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
      <Menu.Content className={cn(SHORT, "w-60")}>
        {boards.map((board) => {
          const color = asPaletteColor(board.color);
          return (
            <Menu.Sub key={board.id}>
              <Menu.SubTrigger>
                <span
                  aria-hidden="true"
                  className={cn("size-2.5 shrink-0 rounded-full", color ? DOT_COLOR[color] : "bg-muted-foreground/40")}
                />
                <span className="min-w-0 flex-1 truncate">{board.name}</span>
              </Menu.SubTrigger>
              <Menu.SubContent className={cn(SHORT, "w-52")}>
                {board.columns.map((column) => (
                  <Menu.Item key={column.id} onClick={() => onPick({ board, column })}>
                    <span className="truncate">{column.name}</span>
                  </Menu.Item>
                ))}
              </Menu.SubContent>
            </Menu.Sub>
          );
        })}
      </Menu.Content>
    </Menu.Root>
  );
}
