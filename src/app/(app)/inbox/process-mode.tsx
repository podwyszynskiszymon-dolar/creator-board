"use client";

import { Archive, ArrowLeft, ArrowRight, ChevronDown, ExternalLink, PartyPopper, SkipForward, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";

import { DueDateChip, PriorityPill } from "@/components/card-badges";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { CardSummary } from "@/server/services/cards";

import { archiveCardAction, moveCardToBoardAction, updateCardAction } from "../cards/actions";
import { BoardColumnMenu, type BoardTarget, type PickedTarget } from "./board-column-menu";

const BUTTON =
  "flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-ring active:scale-[0.97] disabled:opacity-50 motion-reduce:transition-none";

/** True while the person is typing (shortcuts must not fire then). */
function typing(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/**
 * Process mode (/inbox?process=1): one idea at a time. For each: move it to a
 * board and column, archive it, or skip it. The last board and column chosen
 * are offered again as one button, so sorting many ideas into the same place
 * is one click (or the M key) each. Keyboard: M move, A archive, S or → skip,
 * ← back, Esc leave.
 */
export function ProcessMode({ cards, boards }: { cards: CardSummary[]; boards: BoardTarget[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [index, setIndex] = useState(0);
  const [last, setLast] = useState<PickedTarget | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // A moved or archived card leaves `cards` (the page refreshes), so the same index shows the next one.
  const card = cards[Math.min(index, cards.length - 1)] ?? null;
  const position = card ? cards.indexOf(card) : -1;
  const exit = () => router.replace("/inbox", { scroll: false });

  function act(task: () => Promise<{ error: string | null; undoTx?: string | null }>, message: string) {
    startTransition(async () => {
      const result = await task();
      if (result.error) toast({ message: result.error, tone: "error" });
      else toast({ message, tone: "default", undoTx: result.undoTx });
    });
  }

  function move(target: PickedTarget) {
    if (!card) return;
    setLast(target);
    act(
      () => moveCardToBoardAction(card.id, target.board.id, target.column.id),
      t.inbox.moved(card.title, `${target.board.name} · ${target.column.name}`),
    );
  }

  const archive = () => card && act(() => archiveCardAction(card.id), t.inbox.archivedOne(card.title));
  const skip = () => setIndex((current) => (position >= 0 && position < cards.length - 1 ? position + 1 : current));
  const back = () => setIndex(() => Math.max(0, position - 1));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (typing(event.target) || menuOpen || pending || event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "escape") exit();
      else if (!card) return;
      else if (key === "m") {
        event.preventDefault();
        if (last) move(last);
        else setMenuOpen(true);
      } else if (key === "a") archive();
      else if (key === "s" || key === "arrowright") skip();
      else if (key === "arrowleft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!card) {
    return (
      <section className="flex flex-col items-center gap-3 rounded-3xl bg-card px-6 py-14 text-center shadow-panel dark:border">
        <PartyPopper className="size-8 text-caramel" aria-hidden="true" />
        <h2 className="text-xl font-semibold">{t.inbox.inboxZero}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">{t.inbox.inboxZeroHint}</p>
        <button type="button" onClick={exit} className={cn(BUTTON, "bg-primary text-primary-foreground")}>
          {t.inbox.backToInbox}
        </button>
      </section>
    );
  }

  return (
    <section aria-label={t.inbox.processTitle} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium tabular-nums text-muted-foreground" aria-live="polite">
          {t.inbox.position(position + 1, cards.length)}
        </p>
        <button
          type="button"
          onClick={exit}
          className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden="true" /> {t.inbox.leaveProcess}
          <Key>Esc</Key>
        </button>
      </div>

      {/* Progress through the inbox. SVG attributes, not an inline style (the CSP blocks those). */}
      <svg viewBox="0 0 100 1" preserveAspectRatio="none" className="h-1 w-full overflow-hidden rounded-full" aria-hidden="true">
        <rect width="100" height="1" className="fill-muted" />
        <rect width={((position + 1) / cards.length) * 100} height="1" className="fill-caramel" />
      </svg>

      <article key={card.id} className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-panel md:p-8 dark:border">
        <TitleField cardId={card.id} title={card.title} />
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <PriorityPill priority={card.priority} />
          {card.dueDate && <DueDateChip dueDate={card.dueDate} />}
          {card.checklistTotal > 0 && (
            <span className="tabular-nums">{t.inbox.checklistProgress(card.checklistDone, card.checklistTotal)}</span>
          )}
          <Link
            href={`/inbox?card=${card.id}`}
            className="ml-auto flex h-10 items-center gap-1.5 rounded-full px-3 font-medium hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring md:h-8"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" /> {t.inbox.openCard}
          </Link>
        </div>
      </article>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        {last && (
          <button
            type="button"
            disabled={pending}
            onClick={() => move(last)}
            className={cn(BUTTON, "col-span-2 min-w-0 bg-primary text-primary-foreground hover:bg-primary/90")}
          >
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.inbox.moveAgain(`${last.board.name} · ${last.column.name}`)}</span>
            <Key onInk>M</Key>
          </button>
        )}
        {boards.length > 0 && (
          <BoardColumnMenu
            boards={boards}
            disabled={pending}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            label={t.inbox.moveLabel(card.title)}
            onPick={move}
            triggerClassName={cn(
              BUTTON,
              "col-span-2",
              last ? "bg-card shadow-panel hover:bg-muted dark:border" : "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
            trigger={
              <>
                <ArrowRight className="size-4" aria-hidden="true" /> {last ? t.inbox.moveElsewhere : t.inbox.moveTo}
                <ChevronDown className="size-4" aria-hidden="true" />
                {!last && <Key onInk>M</Key>}
              </>
            }
          />
        )}
        <button type="button" disabled={pending} onClick={archive} className={cn(BUTTON, "bg-card shadow-panel hover:bg-muted dark:border")}>
          <Archive className="size-4" aria-hidden="true" /> {t.inbox.archive} <Key>A</Key>
        </button>
        <button
          type="button"
          disabled={pending || position >= cards.length - 1}
          onClick={skip}
          className={cn(BUTTON, "bg-card shadow-panel hover:bg-muted dark:border")}
        >
          <SkipForward className="size-4" aria-hidden="true" /> {t.inbox.skip} <Key>S</Key>
        </button>
        {position > 0 && (
          <button type="button" onClick={back} className={cn(BUTTON, "col-span-2 text-muted-foreground hover:bg-muted sm:col-span-1")}>
            <ArrowLeft className="size-4" aria-hidden="true" /> {t.inbox.previous}
          </button>
        )}
      </div>
      {boards.length === 0 && <p className="text-sm text-muted-foreground">{t.inbox.noBoardsToMove}</p>}
    </section>
  );
}

/** A small keyboard hint; hidden on phones (no keyboard) and for screen readers (the button says it). */
function Key({ children, onInk = false }: { children: ReactNode; onInk?: boolean }) {
  return (
    <kbd
      aria-hidden="true"
      className={cn(
        "hidden rounded-md border px-1.5 font-mono text-[0.6875rem] leading-5 md:inline-block",
        onInk ? "border-white/25 text-primary-foreground/80" : "border-border text-muted-foreground",
      )}
    >
      {children}
    </kbd>
  );
}

/** The card's title, editable in place: saved when the field loses focus or on Enter. */
function TitleField({ cardId, title }: { cardId: string; title: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const [value, setValue] = useState(title);
  const [, startTransition] = useTransition();

  function save() {
    const next = value.trim();
    if (!next || next === title) {
      setValue(title);
      return;
    }
    startTransition(async () => {
      const result = await updateCardAction(cardId, { title: next });
      if (result.error) {
        toast({ message: result.error, tone: "error" });
        setValue(title);
      } else toast({ message: t.inbox.renamed, tone: "default", undoTx: result.undoTx });
    });
  }

  return (
    <input
      value={value}
      maxLength={200}
      onChange={(event) => setValue(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          event.preventDefault();
          setValue(title);
          event.currentTarget.blur();
        }
      }}
      aria-label={t.inbox.titleLabel}
      className="w-full rounded-xl border border-transparent bg-transparent px-2 py-1 -mx-2 text-2xl font-semibold tracking-tight outline-none hover:border-border focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 md:text-3xl"
    />
  );
}
