"use client";

import { Menu } from "@base-ui/react/menu";
import { ArrowRight, ChevronDown } from "lucide-react";

import { DOT_COLOR } from "@/components/board-icon";
import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";
import { asPaletteColor } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";

import { moveCardToBoardAction } from "../cards/actions";

export type BoardOption = { id: string; name: string; color: string };

const ITEM =
  "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-muted";

/** "Move to board ▾" under an inbox card: the card goes to that board's first column. */
export function MoveToBoard({ cardId, title, boards }: { cardId: string; title: string; boards: BoardOption[] }) {
  const { t } = useI18n();
  const { run, pending } = useQuickAction();

  if (boards.length === 0) return null;

  return (
    <Menu.Root>
      <Menu.Trigger
        disabled={pending}
        aria-label={t.inbox.moveLabel(title)}
        className="flex h-10 items-center gap-1.5 self-start rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-muted md:h-8"
      >
        <ArrowRight className="size-3.5" aria-hidden="true" /> {t.inbox.moveToBoard}
        <ChevronDown className="size-3.5" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} align="start" className="z-50 outline-none">
          <Menu.Popup className="max-h-80 w-56 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
            {boards.map((board) => {
              const color = asPaletteColor(board.color);
              return (
                <Menu.Item
                  key={board.id}
                  className={ITEM}
                  onClick={() => run(() => moveCardToBoardAction(cardId, board.id), t.inbox.moved(title, board.name))}
                >
                  <span
                    aria-hidden="true"
                    className={cn("size-2.5 shrink-0 rounded-full", color ? DOT_COLOR[color] : "bg-muted-foreground/40")}
                  />
                  <span className="truncate">{board.name}</span>
                </Menu.Item>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
