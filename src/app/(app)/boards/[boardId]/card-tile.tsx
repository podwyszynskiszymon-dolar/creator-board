"use client";

import { Menu } from "@base-ui/react/menu";
import { Archive, CheckSquare, Copy, Link2, MessageSquare, MoreHorizontal, Timer, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";

import { BlockedBadge, DueDateChip, EstimateChip, PriorityPill, TagChip } from "@/components/card-badges";
import { useRunningTimer } from "@/components/timer";
import { Avatar } from "@/components/ui/avatar";
import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";
import { DOT_COLOR } from "@/components/board-icon";
import { DONE_FADE } from "@/lib/palette-styles";
import type { PaletteColor } from "@/lib/schemas/boards";
import { formatTracked } from "@/lib/time";
import { hrefWith } from "@/lib/url-params";
import { cn } from "@/lib/utils";
import type { CardSummary } from "@/server/services/cards";
import { POPUP } from "@/components/ui/menu-styles";

import { archiveCardAction, deleteCardPermanentlyAction, duplicateCardAction } from "../../cards/actions";

import { useBoard, useOpeningCard } from "./board-context";

export type TagInfo = { id: string; name: string; color: string };

/**
 * One card on the board. Clicking it opens the details panel (?card=<id> in
 * the address, so it can be linked and survives a reload).
 */
export function CardTile({
  card,
  tags,
  drag,
  accent = null,
  done = false,
}: {
  card: CardSummary;
  tags: Map<string, TagInfo>;
  /** The column's color: a thin bar of it on the tile's left edge (none in the inbox or a plain column). */
  accent?: PaletteColor | null;
  /** The card is in the done column: shown faded (DONE_FADE). */
  done?: boolean;
  /** Drag and drop hooks from the column (left out for the floating copy while dragging). */
  drag?: { ref: (element: HTMLElement | null) => void; props: Record<string, unknown> };
}) {
  const { t } = useI18n();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const cardTags = card.tagIds.map((id) => tags.get(id)).filter((tag): tag is TagInfo => tag !== undefined);
  const { people, readOnly } = useBoard();
  const { setOpening } = useOpeningCard();
  // Inbox cards have no assignees; people missing from the map (left the board) are not shown.
  const assignees = (card.assigneeIds ?? []).flatMap((id) => (people[id] ? [people[id]] : []));
  // Your own running timer is on this card (other people's timers are not shown live).
  const timing = useRunningTimer()?.cardId === card.id;
  const hasFooter =
    timing ||
    card.trackedMinutes > 0 ||
    assignees.length > 0 ||
    card.priority !== "none" ||
    card.dueDate ||
    card.estimateMinutes !== null ||
    card.checklistTotal > 0 ||
    card.linkCount > 0 ||
    card.commentCount > 0 ||
    card.blocked;

  return (
    <article
      data-card-id={card.id}
      className={cn(
        // Only transform and shadow animate (cheap for the browser); the lift is a hint that the card can be picked up.
        // card-enter (globals.css): rises in when it appears, and animates the hover lift.
        "group card-enter relative overflow-hidden rounded-xl bg-card text-card-foreground shadow-panel hover:-translate-y-0.5 hover:shadow-lift motion-reduce:hover:translate-y-0 dark:border",
        done && DONE_FADE,
      )}
    >
      {accent && (
        <span aria-hidden="true" className={cn("absolute inset-y-3 left-0 w-[3px] rounded-r-full", DOT_COLOR[accent])} />
      )}
      <Link
        // Keeps the rest of the address (search, filters) while the panel is open.
        href={hrefWith(pathname, searchParams, { card: card.id, new: null })}
        scroll={false}
        ref={drag?.ref}
        {...drag?.props}
        // dnd-kit marks drag handles as buttons; this stays a link (Enter opens the card).
        role={undefined}
        // Show the panel straight away while the card's details load (opening-card.tsx).
        // Not for Ctrl / Cmd / Shift clicks, which open a new tab or window.
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          if (searchParams.get("card") !== card.id) setOpening({ id: card.id, title: card.title });
        }}
        className="flex flex-col gap-2 rounded-xl p-3.5 outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-ring"
      >
        {card.coverUrl && (
          // Cover = the card's first photo, edge to edge at the top of the tile.
          // Plain <img>: a private, short-lived signed link (see card-photos.tsx).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={card.coverUrl}
            alt=""
            loading="lazy"
            className="-mx-3.5 -mt-3.5 mb-1 aspect-[16/9] w-[calc(100%+1.75rem)] max-w-none object-cover"
          />
        )}
        {cardTags.length > 0 && (
          <div className="flex flex-wrap gap-1 pr-9 md:pr-6">
            {cardTags.map((tag) => (
              <TagChip key={tag.id} name={tag.name} color={tag.color} />
            ))}
          </div>
        )}
        <h3 className="pr-9 text-sm md:pr-6 leading-snug font-medium break-words">{card.title}</h3>
        {hasFooter && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <PriorityPill priority={card.priority} />
            {card.dueDate && <DueDateChip dueDate={card.dueDate} />}
            {card.estimateMinutes !== null && <EstimateChip minutes={card.estimateMinutes} />}
            {card.blocked && <BlockedBadge />}
            {card.checklistTotal > 0 && (
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  card.checklistDone === card.checklistTotal && "text-pal-green-text",
                )}
                title={t.badges.checklist}
              >
                <CheckSquare className="size-3" aria-hidden="true" />
                <span className="sr-only">{t.badges.checklist} </span>
                {card.checklistDone}/{card.checklistTotal}
              </span>
            )}
            {card.linkCount > 0 && (
              <span className="inline-flex items-center gap-1" title={t.badges.links}>
                <Link2 className="size-3" aria-hidden="true" />
                <span className="sr-only">{t.badges.links} </span>
                {card.linkCount}
              </span>
            )}
            {(timing || card.trackedMinutes > 0) && (
              <span
                className={cn("inline-flex items-center gap-1", timing && "font-medium text-caramel-text")}
                title={timing ? t.badges.timerRunning : t.badges.tracked(formatTracked(card.trackedMinutes))}
              >
                {timing ? (
                  // A small caramel dot breathes while your timer runs (the rest of the card stays still).
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-caramel motion-safe:animate-pulse" />
                ) : (
                  <Timer className="size-3" aria-hidden="true" />
                )}
                <span className="sr-only">
                  {timing ? `${t.badges.timerRunning}. ` : ""}
                  {t.badges.tracked(formatTracked(card.trackedMinutes))}
                </span>
                <span aria-hidden="true">{formatTracked(card.trackedMinutes)}</span>
              </span>
            )}
            {card.commentCount > 0 && (
              <span className="inline-flex items-center gap-1" title={t.badges.comments}>
                <MessageSquare className="size-3" aria-hidden="true" />
                <span className="sr-only">{t.badges.comments} </span>
                {card.commentCount}
              </span>
            )}
            {assignees.length > 0 && (
              <span className="ml-auto flex -space-x-1.5" aria-label={t.badges.assigned(assignees.map((p) => p.name).join(", "))}>
                {assignees.slice(0, 3).map((person) => (
                  <Avatar key={person.id} name={person.name} src={person.avatarUrl} size="sm" className="size-6 text-[10px]" />
                ))}
              </span>
            )}
          </div>
        )}
      </Link>
      {!readOnly && <CardMenu cardId={card.id} title={card.title} overPhoto={card.coverUrl !== null} />}
    </article>
  );
}

const ITEM =
  "flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-sm outline-none select-none data-disabled:opacity-50 data-highlighted:bg-muted";

/** "…" on a card: archive, or delete permanently (needs a second click). */
function CardMenu({ cardId, title, overPhoto }: { cardId: string; title: string; overPhoto: boolean }) {
  const { t } = useI18n();
  const { run, pending } = useQuickAction();
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <Menu.Root onOpenChange={(open) => !open && setConfirmDelete(false)}>
      <Menu.Trigger
        disabled={pending}
        aria-label={t.board.cardOptions(title)}
        className={cn(
          "absolute top-1.5 right-1.5 flex size-10 items-center justify-center rounded-full text-muted-foreground transition-[opacity,background-color] duration-150 hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-muted data-popup-open:opacity-100 md:size-7 md:opacity-0 md:group-hover:opacity-100",
          // On a cover photo the button gets its own background so it stays readable.
          overPhoto && "bg-card/90 text-foreground",
        )}
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} align="end" className="z-50 outline-none">
          <Menu.Popup className={cn(POPUP, "w-56")}>
            <Menu.Item className={ITEM} onClick={() => run(() => duplicateCardAction(cardId), t.card.duplicated(title))}>
              <Copy className="size-4" aria-hidden="true" /> {t.card.duplicate}
            </Menu.Item>
            <Menu.Item className={ITEM} onClick={() => run(() => archiveCardAction(cardId), t.board.cardArchived(title))}>
              <Archive className="size-4" aria-hidden="true" /> {t.board.archive}
            </Menu.Item>
            <Menu.Separator className="my-1 h-px bg-border" />
            {confirmDelete ? (
              <Menu.Item
                className={cn(ITEM, "font-medium text-destructive")}
                onClick={() =>
                  // No undoTx comes back, so the toast has no Undo button.
                  run(() => deleteCardPermanentlyAction(cardId), t.board.cardDeleted(title))
                }
              >
                <Trash2 className="size-4" aria-hidden="true" /> {t.board.yesDeleteForever}
              </Menu.Item>
            ) : (
              <Menu.Item className={cn(ITEM, "text-destructive")} closeOnClick={false} onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" aria-hidden="true" /> {t.board.deletePermanently}
              </Menu.Item>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
