"use client";

import { Menu } from "@base-ui/react/menu";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Check, ChevronRight, Clock, MoreHorizontal, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef, useState, type KeyboardEvent } from "react";

import { DOT_COLOR } from "@/components/board-icon";
import { DragHandle, useSortableItem } from "@/components/sortable";
import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";
import { formatEstimate, totalEstimate } from "@/lib/estimate";
import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";
import { COLUMN_SURFACE } from "@/lib/palette-styles";
import { hrefWith, pushQueryOnClick } from "@/lib/url-params";
import { cn } from "@/lib/utils";
import type { CardSummary } from "@/server/services/cards";
import { POPUP } from "@/components/ui/menu-styles";

import { useBoard } from "./board-context";
import { CardTile, type TagInfo } from "./card-tile";
import { deleteColumnAction, deleteColumnMovingCardsAction, updateColumnAction } from "./settings/structure-actions";

/**
 * "+ Add card" at the bottom of a column. It opens the new-card panel
 * (?new=<columnId>), where the title and details are filled in. The click only
 * changes the address in the browser, so the panel opens at once.
 * data-add-card lets the panel return focus here when it closes.
 */
function AddCardLink({ columnId, empty }: { columnId: string; empty: boolean }) {
  const { t } = useI18n();
  const href = hrefWith(usePathname(), useSearchParams(), {
    new: columnId,
    card: null,
  });

  // Empty column: the "Add card" button sits inside the "No cards yet" box.
  if (empty) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-current/15 px-3 py-5 text-center text-muted-foreground">
        <Sparkles className="size-5 opacity-60" aria-hidden="true" />
        <p className="text-xs">{t.board.noCardsYet}</p>
        <Link
          href={href}
          scroll={false}
          onClick={(event) => pushQueryOnClick(event, { new: columnId, card: null })}
          data-add-card={columnId}
          className="flex min-h-10 items-center gap-1.5 rounded-lg bg-background/80 px-3 py-1.5 text-sm font-medium text-foreground shadow-xs hover:bg-background focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Plus className="size-4" aria-hidden="true" /> {t.board.addCard}
        </Link>
      </div>
    );
  }

  return (
    <Link
      href={href}
      scroll={false}
      onClick={(event) => pushQueryOnClick(event, { new: columnId, card: null })}
      data-add-card={columnId}
      className="flex min-h-10 items-center gap-1.5 rounded-md px-2 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Plus className="size-4" aria-hidden="true" /> {t.board.addCard}
    </Link>
  );
}

export type Column = { id: string; name: string; color: string | null };

function isColor(value: string | null): value is PaletteColor {
  return value !== null && (PALETTE as readonly string[]).includes(value);
}

/**
 * One column on the board:
 * - drag the grip to reorder
 * - click the name to rename it (Enter saves, Escape cancels)
 * - "…" menu: rename, color, remove
 */
export function ColumnView({
  column,
  canRemove,
  cards,
  tags,
  otherColumns,
  filtering = false,
  done = false,
}: {
  column: Column;
  canRemove: boolean;
  /** The cards to show (while filtering: only the matching ones). */
  cards: CardSummary[];
  tags: Map<string, TagInfo>;
  otherColumns: { id: string; name: string }[];
  /** A search or filter is active (changes the empty message). */
  filtering?: boolean;
  /** This is the done column (the last one): its cards are shown faded. */
  done?: boolean;
}) {
  const { t } = useI18n();
  const { readOnly } = useBoard();
  const { ref, style, isDragging, handleRef, handleProps } = useSortableItem(column.id, { type: "column" });
  const { setNodeRef: setDropRef } = useDroppable({
    id: `drop:${column.id}`,
    data: { type: "column-drop", columnId: column.id },
  });
  const { run, pending } = useQuickAction();
  const [editing, setEditing] = useState(false);
  const color = isColor(column.color) ? column.color : null;
  const totalMinutes = totalEstimate(cards);

  function saveName(value: string) {
    setEditing(false);
    const name = value.trim();
    if (!name || name === column.name) return;
    run(() => updateColumnAction(column.id, { name }), t.board.columnRenamed(name));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") event.currentTarget.blur();
    if (event.key === "Escape") {
      event.currentTarget.value = column.name;
      setEditing(false);
    }
  }

  function setColor(next: PaletteColor | null) {
    if (next === color) return;
    run(
      () => updateColumnAction(column.id, { color: next }),
      next ? t.board.columnColored(column.name, t.colors[next]) : t.board.columnColorRemoved(column.name),
    );
  }

  return (
    <section
      ref={ref}
      style={style}
      aria-label={column.name}
      className={cn(
        "flex w-[85vw] max-w-72 shrink-0 snap-start flex-col gap-3 rounded-3xl p-3 sm:w-72",
        COLUMN_SURFACE,
        isDragging && "z-10 bg-background shadow-lift ring-2 ring-caramel/50",
      )}
    >
      <h2 className="flex items-center gap-1 text-sm font-semibold">
        {!readOnly && (
          <DragHandle label={t.board.reorderColumn(column.name)} handleRef={handleRef} handleProps={handleProps} />
        )}
        <span
          aria-hidden="true"
          className={cn("size-2.5 shrink-0 rounded-full", color ? DOT_COLOR[color] : "bg-muted-foreground/40")}
        />
        {readOnly ? (
          <span className="min-w-0 flex-1 truncate px-1 py-0.5">{column.name}</span>
        ) : editing ? (
          <input
            autoFocus
            defaultValue={column.name}
            maxLength={40}
            aria-label={t.board.renameColumnLabel(column.name)}
            onBlur={(event) => saveName(event.currentTarget.value)}
            onKeyDown={onKeyDown}
            className="h-7 min-w-0 flex-1 rounded-full border border-ring bg-card px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title={t.board.clickToRename}
            aria-label={t.board.clickToRenameLabel(column.name)}
            className="min-h-10 min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring md:min-h-0"
          >
            {column.name}
          </button>
        )}
        {totalMinutes !== null && (
          // Sum of the estimates of the cards shown (while filtering: the matching ones).
          <span
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground tabular-nums"
            title={t.board.totalEstimateTitle}
          >
            <Clock className="size-3" aria-hidden="true" />
            <span className="sr-only">{t.board.totalEstimate}</span>
            {formatEstimate(totalMinutes)}
          </span>
        )}
        <span className="rounded-full bg-card px-2 text-xs font-medium text-muted-foreground tabular-nums">
          <span className="sr-only">{t.board.cardsCount}</span>
          {cards.length}
        </span>
        {!readOnly && (
          <ColumnMenu
            columnName={column.name}
            color={color}
            canRemove={canRemove}
            cardCount={cards.length}
            otherColumns={otherColumns}
            disabled={pending}
            onRename={() => setEditing(true)}
            onColor={setColor}
            onRemove={() => run(() => deleteColumnAction(column.id), t.board.columnRemoved(column.name))}
            onRemoveMovingCards={(target) =>
              run(
                () => deleteColumnMovingCardsAction(column.id, target.id),
                t.board.columnRemovedMoved(column.name, target.name),
              )
            }
          />
        )}
      </h2>
      {/* The card area is also a drop zone, so an empty column accepts cards. */}
      <SortableContext
        items={cards.map((card) => card.id)}
        strategy={verticalListSortingStrategy}
        disabled={filtering || readOnly}
      >
        <div ref={setDropRef} className="flex flex-1 flex-col gap-3">
          {cards.length > 0 && (
            <ul className="flex flex-col gap-2.5">
              {cards.map((card) => (
                <SortableCard key={card.id} card={card} tags={tags} accent={color} done={done} />
              ))}
            </ul>
          )}
          {filtering && cards.length === 0 && (
            <p className="rounded-xl border border-dashed border-current/15 px-3 py-4 text-center text-xs text-muted-foreground">
              {t.board.noMatchingCards}
            </p>
          )}
          {readOnly ? (
            cards.length === 0 && (
              <p className="rounded-xl border border-dashed border-current/15 px-3 py-5 text-center text-xs text-muted-foreground">
                {t.board.noCardsYet}
              </p>
            )
          ) : (
            <AddCardLink columnId={column.id} empty={!filtering && cards.length === 0} />
          )}
        </div>
      </SortableContext>
    </section>
  );
}

/** One card in a column; the card itself is what you drag. */
function SortableCard({
  card,
  tags,
  accent,
  done,
}: {
  card: CardSummary;
  tags: Map<string, TagInfo>;
  accent: PaletteColor | null;
  done: boolean;
}) {
  const { ref, style, isDragging, handleRef, handleProps } = useSortableItem(card.id, { type: "card" });
  return (
    // While dragging, the card stays here as a faded placeholder; a copy follows the pointer.
    <li ref={ref} style={style} className={cn(isDragging && "opacity-40")}>
      <CardTile card={card} tags={tags} accent={accent} done={done} drag={{ ref: handleRef, props: handleProps }} />
    </li>
  );
}

const ITEM =
  "flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-sm outline-none select-none data-disabled:opacity-50 data-highlighted:bg-muted";

/**
 * The "…" menu (Base UI Menu: keyboard navigation, focus handling and screen
 * reader support built in; positioned with JavaScript, which our CSP allows).
 */
function ColumnMenu({
  columnName,
  color,
  canRemove,
  cardCount,
  otherColumns,
  disabled,
  onRename,
  onColor,
  onRemove,
  onRemoveMovingCards,
}: {
  columnName: string;
  color: PaletteColor | null;
  canRemove: boolean;
  cardCount: number;
  otherColumns: { id: string; name: string }[];
  disabled: boolean;
  onRename: () => void;
  onColor: (color: PaletteColor | null) => void;
  onRemove: () => void;
  onRemoveMovingCards: (target: { id: string; name: string }) => void;
}) {
  // After "Rename", focus must stay in the name field instead of jumping back
  // to the "…" button (which would close the field straight away).
  const renaming = useRef(false);
  const { t } = useI18n();

  return (
    <Menu.Root>
      <Menu.Trigger
        disabled={disabled}
        aria-label={t.board.columnOptions(columnName)}
        className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-muted md:size-7"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50 outline-none">
          <Menu.Popup
            finalFocus={() => {
              const restore = !renaming.current;
              renaming.current = false;
              return restore;
            }}
            className={cn(POPUP, "w-52")}
          >
            <Menu.Item
              className={ITEM}
              onClick={() => {
                renaming.current = true;
                onRename();
              }}
            >
              <Pencil className="size-4" aria-hidden="true" /> {t.board.rename}
            </Menu.Item>

            <Menu.Separator className="my-1 h-px bg-border" />
            <Menu.Group>
              <Menu.GroupLabel className="px-2 py-1 text-xs text-muted-foreground">{t.board.color}</Menu.GroupLabel>
              <Menu.RadioGroup
                value={color ?? "none"}
                onValueChange={(value: string) => onColor(value === "none" ? null : (value as PaletteColor))}
                className="grid grid-cols-6 gap-1 px-2 pb-1"
              >
                <Menu.RadioItem
                  value="none"
                  closeOnClick
                  aria-label={t.board.noColor}
                  className="flex size-6 items-center justify-center rounded-full border outline-none data-highlighted:ring-2 data-highlighted:ring-ring"
                >
                  <Menu.RadioItemIndicator>
                    <Check className="size-3" aria-hidden="true" />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
                {PALETTE.map((option) => (
                  <Menu.RadioItem
                    key={option}
                    value={option}
                    closeOnClick
                    aria-label={t.colors[option]}
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-white outline-none data-highlighted:ring-2 data-highlighted:ring-ring data-highlighted:ring-offset-1 data-highlighted:ring-offset-popover",
                      DOT_COLOR[option],
                    )}
                  >
                    <Menu.RadioItemIndicator>
                      <Check className="size-3" aria-hidden="true" />
                    </Menu.RadioItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Group>

            <Menu.Separator className="my-1 h-px bg-border" />
            {!canRemove ? (
              <Menu.Item className={cn(ITEM, "text-destructive")} disabled>
                <Trash2 className="size-4" aria-hidden="true" /> {t.board.removeNeedsThree}
              </Menu.Item>
            ) : cardCount === 0 ? (
              <Menu.Item className={cn(ITEM, "text-destructive")} onClick={onRemove}>
                <Trash2 className="size-4" aria-hidden="true" /> {t.board.removeColumn}
              </Menu.Item>
            ) : (
              // A column with cards: choose where its cards go, then it is removed.
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger className={cn(ITEM, "justify-between text-destructive data-popup-open:bg-muted")}>
                  <span className="flex items-center gap-2">
                    <Trash2 className="size-4" aria-hidden="true" /> {t.board.removeColumnMenu}
                  </span>
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner sideOffset={4} className="z-50 outline-none">
                    <Menu.Popup className={cn(POPUP, "w-56")}>
                      <Menu.Group>
                        <Menu.GroupLabel className="px-2 py-1 text-xs text-muted-foreground">
                          {t.board.moveItsCards(cardCount)}
                        </Menu.GroupLabel>
                        {otherColumns.map((target) => (
                          <Menu.Item key={target.id} className={ITEM} onClick={() => onRemoveMovingCards(target)}>
                            {target.name}
                          </Menu.Item>
                        ))}
                      </Menu.Group>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
