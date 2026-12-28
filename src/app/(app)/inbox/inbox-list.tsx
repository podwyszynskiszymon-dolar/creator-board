"use client";

import { Archive, ArrowRight, Check, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";

import { useToast } from "@/components/toast";
import { Button, buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { CardSummary } from "@/server/services/cards";

import { CardTile, type TagInfo } from "../boards/[boardId]/card-tile";
import { archiveCardsAction, moveCardsToBoardAction, type ManyCardsResult } from "../cards/actions";
import { BoardColumnMenu, type BoardTarget } from "./board-column-menu";
import { MoveToBoard } from "./move-to-board";

/** Inbox cards cannot have tags (tags belong to a board), so tiles get an empty tag list. */
const NO_TAGS = new Map<string, TagInfo>();

/** Buttons on the dark selection bar. */
const ON_BAR = "gap-1.5 px-3 text-ink-foreground hover:bg-white/10";

/**
 * The inbox cards, each with "Select" and "Move to board". Selecting cards
 * shows a bar at the bottom to move them all to one column or archive them.
 * Esc clears the selection.
 */
export function InboxList({ cards, boards }: { cards: CardSummary[]; boards: BoardTarget[] }) {
  const { t, msg } = useI18n();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  // Cards that left the inbox (moved, archived, by another tab) drop out of the selection.
  const present = new Set(cards.map((card) => card.id));
  const chosen = [...selected].filter((id) => present.has(id));

  useEffect(() => {
    if (selected.size === 0) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setSelected(new Set());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected.size]);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function runMany(task: () => Promise<ManyCardsResult>, success: (count: number) => string) {
    startTransition(async () => {
      const result = await task();
      if (result.error) {
        toast({ message: msg(result.error), tone: "error" });
        return;
      }
      toast({
        message: result.failed > 0 ? `${success(result.done)} ${t.inbox.someFailed(result.failed)}` : success(result.done),
        tone: result.failed > 0 ? "error" : "default",
      });
      setSelected(new Set());
    });
  }

  const allSelected = chosen.length === cards.length;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t.inbox.selectHint}</p>
        <Button
          variant="ghost"
          onClick={() => setSelected(allSelected ? new Set() : new Set(cards.map((card) => card.id)))}
          className="px-3 text-muted-foreground hover:text-foreground"
        >
          {allSelected ? t.inbox.selectNone : t.inbox.selectAll}
        </Button>
      </div>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {cards.map((card) => {
          const isSelected = selected.has(card.id);
          return (
            <li
              key={card.id}
              className={cn(
                "flex flex-col gap-1 rounded-[1.25rem] transition-shadow duration-150 motion-reduce:transition-none",
                isSelected && "ring-2 ring-ring ring-offset-2 ring-offset-background",
              )}
            >
              <CardTile card={card} tags={NO_TAGS} />
              <div className="flex flex-wrap items-center gap-1">
                <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring md:h-8">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggle(card.id)}
                    aria-label={t.inbox.selectLabel(card.title)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="flex size-4 items-center justify-center rounded border border-input bg-card peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground"
                  >
                    {isSelected && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  {t.inbox.select}
                </label>
                <MoveToBoard cardId={card.id} title={card.title} boards={boards} />
              </div>
            </li>
          );
        })}
      </ul>

      {chosen.length > 0 && (
        // Above the phone's bottom bar; on wide screens near the bottom of the page.
        <div
          role="region"
          aria-label={t.inbox.selectionBar}
          className="sticky bottom-24 z-30 mx-auto flex w-full max-w-xl flex-wrap items-center gap-1 rounded-card-sm sm:gap-2 bg-ink p-1.5 pl-4 text-ink-foreground shadow-lift md:bottom-6"
        >
          <span className="mr-auto text-sm font-medium tabular-nums" aria-live="polite">
            {t.inbox.selectedCount(chosen.length)}
          </span>
          {boards.length > 0 && (
            <BoardColumnMenu
              boards={boards}
              disabled={pending}
              label={t.inbox.moveSelected(chosen.length)}
              triggerClassName={buttonClass({ className: "gap-1.5 bg-caramel px-3 text-[#161616] hover:bg-caramel/90" })}
              trigger={
                <>
                  <ArrowRight className="size-4" aria-hidden="true" /> {t.inbox.moveTo}
                </>
              }
              onPick={({ board, column }) =>
                runMany(
                  () => moveCardsToBoardAction(chosen, board.id, column.id),
                  (count) => t.inbox.movedMany(count, `${board.name} · ${column.name}`),
                )
              }
            />
          )}
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => runMany(() => archiveCardsAction(chosen), t.inbox.archivedMany)}
            // Icon only on phones, so the bar stays one line at 320 px.
            className={cn(ON_BAR, "max-sm:size-10 max-sm:px-0")}
          >
            <Archive className="size-4" aria-hidden="true" /> <span className="max-sm:sr-only">{t.inbox.archive}</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSelected(new Set())}
            aria-label={t.inbox.clearSelection}
            className={cn(ON_BAR, "px-0")}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      )}
    </>
  );
}
