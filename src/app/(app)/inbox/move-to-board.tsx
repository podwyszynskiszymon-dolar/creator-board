"use client";

import { ArrowRight, ChevronDown } from "lucide-react";

import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";

import { moveCardToBoardAction } from "../cards/actions";
import { BoardColumnMenu, type BoardTarget } from "./board-column-menu";

/** "Move to board ▾" under an inbox card: pick a board, then the column the card goes to. */
export function MoveToBoard({ cardId, title, boards }: { cardId: string; title: string; boards: BoardTarget[] }) {
  const { t } = useI18n();
  const { run, pending } = useQuickAction();

  if (boards.length === 0) return null;

  return (
    <BoardColumnMenu
      boards={boards}
      disabled={pending}
      label={t.inbox.moveLabel(title)}
      triggerClassName="flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-muted md:h-8"
      trigger={
        <>
          <ArrowRight className="size-3.5" aria-hidden="true" /> {t.inbox.moveToBoard}
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </>
      }
      onPick={({ board, column }) =>
        run(
          () => moveCardToBoardAction(cardId, board.id, column.id),
          t.inbox.moved(title, `${board.name} · ${column.name}`),
        )
      }
    />
  );
}
