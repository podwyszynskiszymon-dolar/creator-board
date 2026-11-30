"use client";

import { Menu } from "@base-ui/react/menu";
import { Archive, CheckSquare, Link2, MoreHorizontal, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { BlockedBadge, DueDateChip, PriorityPill, TagChip } from "@/components/card-badges";
import { useQuickAction } from "@/components/use-quick-action";
import { PRIORITY_EDGE } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";
import type { CardSummary } from "@/server/services/cards";

import { archiveCardAction, deleteCardPermanentlyAction } from "../../cards/actions";

export type TagInfo = { id: string; name: string; color: string };

/**
 * One card on the board. Clicking it opens the details panel (?card=<id> in
 * the address, so it can be linked and survives a reload).
 */
export function CardTile({ card, tags }: { card: CardSummary; tags: Map<string, TagInfo> }) {
  const cardTags = card.tagIds.map((id) => tags.get(id)).filter((t): t is TagInfo => t !== undefined);
  const hasFooter =
    card.priority !== "none" || card.dueDate || card.checklistTotal > 0 || card.linkCount > 0 || card.blocked;

  return (
    <article
      data-card-id={card.id}
      className={cn(
        "group relative overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        PRIORITY_EDGE[card.priority],
      )}
    >
      <Link
        href={`?card=${card.id}`}
        scroll={false}
        className="flex flex-col gap-2 rounded-lg p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {cardTags.length > 0 && (
          <div className="flex flex-wrap gap-1 pr-6">
            {cardTags.map((tag) => (
              <TagChip key={tag.id} name={tag.name} color={tag.color} />
            ))}
          </div>
        )}
        <h3 className="pr-6 text-sm leading-snug font-medium break-words">{card.title}</h3>
        {card.descriptionPreview && (
          <p className="line-clamp-2 text-xs text-muted-foreground">{card.descriptionPreview}</p>
        )}
        {hasFooter && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <PriorityPill priority={card.priority} />
            {card.dueDate && <DueDateChip dueDate={card.dueDate} />}
            {card.blocked && <BlockedBadge />}
            {card.checklistTotal > 0 && (
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  card.checklistDone === card.checklistTotal && "text-green-700 dark:text-green-400",
                )}
                title="Checklist"
              >
                <CheckSquare className="size-3" aria-hidden="true" />
                <span className="sr-only">Checklist </span>
                {card.checklistDone}/{card.checklistTotal}
              </span>
            )}
            {card.linkCount > 0 && (
              <span className="inline-flex items-center gap-1" title="Links">
                <Link2 className="size-3" aria-hidden="true" />
                <span className="sr-only">Links </span>
                {card.linkCount}
              </span>
            )}
          </div>
        )}
      </Link>
      <CardMenu cardId={card.id} title={card.title} />
    </article>
  );
}

const ITEM =
  "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-disabled:opacity-50 data-highlighted:bg-muted";

/** "…" on a card: archive, or delete permanently (needs a second click). */
function CardMenu({ cardId, title }: { cardId: string; title: string }) {
  const { run, pending } = useQuickAction();
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <Menu.Root onOpenChange={(open) => !open && setConfirmDelete(false)}>
      <Menu.Trigger
        disabled={pending}
        aria-label={`Options for card ${title}`}
        className="absolute top-2 right-2 flex size-8 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-muted data-popup-open:opacity-100 md:size-6 md:opacity-0 md:group-hover:opacity-100"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} align="end" className="z-50 outline-none">
          <Menu.Popup className="w-56 rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
            <Menu.Item className={ITEM} onClick={() => run(() => archiveCardAction(cardId), `Card "${title}" archived.`)}>
              <Archive className="size-4" aria-hidden="true" /> Archive
            </Menu.Item>
            <Menu.Separator className="my-1 h-px bg-border" />
            {confirmDelete ? (
              <Menu.Item
                className={cn(ITEM, "font-medium text-destructive")}
                onClick={() =>
                  // No undoTx comes back, so the toast has no Undo button.
                  run(() => deleteCardPermanentlyAction(cardId), `Card "${title}" deleted permanently.`)
                }
              >
                <Trash2 className="size-4" aria-hidden="true" /> Yes, delete forever
              </Menu.Item>
            ) : (
              <Menu.Item className={cn(ITEM, "text-destructive")} closeOnClick={false} onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" aria-hidden="true" /> Delete permanently…
              </Menu.Item>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
