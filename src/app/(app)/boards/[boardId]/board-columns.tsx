"use client";

import {
  closestCenter,
  closestCorners,
  defaultDropAnimationSideEffects,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
  type Active,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DropAnimation,
  type KeyboardCoordinateGetter,
  type Over,
} from "@dnd-kit/core";
import { arrayMove, horizontalListSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useLayoutEffect, useMemo, useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";

import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuickAction } from "@/components/use-quick-action";
import { columnOf, doneColumnId, layoutOf, moveCardInLayout, type Layout } from "@/lib/board-layout";
import { shownColumnColor } from "@/lib/palette-styles";
import type { CardSummary } from "@/server/services/cards";

import { moveCardAction } from "../../cards/actions";
import { reorderColumnAction } from "../actions";

import { useBoard } from "./board-context";
import { CardTile, type TagInfo } from "./card-tile";
import { ColumnView, type Column } from "./column-view";
import { useBoardFilter } from "./use-board-filter";
import { FilterBar } from "./filter-bar";
import { createColumnAction } from "./settings/structure-actions";

/**
 * How the dragged card settles into its new place when it is let go: a short
 * ease-out glide (dnd-kit runs it with the Web Animations API, which needs a
 * plain easing string). While it glides, `is-dropping` lets globals.css shrink
 * the lifted card back to its normal size, and the real card under it stays
 * hidden (opacity 0) so there are never two copies on screen.
 */
const DROP_ANIMATION: DropAnimation = {
  duration: 220,
  easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
  sideEffects: defaultDropAnimationSideEffects({
    className: { dragOverlay: "is-dropping" },
    styles: { active: { opacity: "0" } },
  }),
};

/** What a draggable or drop zone is, stored in dnd-kit's `data`. */
export type DragData = { type: "column" } | { type: "card" } | { type: "column-drop"; columnId: string };

const typeOf = (item: Active | Over | null) => (item?.data.current as DragData | undefined)?.type;

/**
 * Columns and cards only ever collide with their own kind.
 * - A column is dropped between columns (closest center).
 * - A card goes where the POINTER is (a card or a column's card area). The
 *   keyboard has no real pointer (dnd-kit starts it at 0,0), so keyboard
 *   drags use the card's top-left corner instead.
 * - Nothing under the point: closest corners (recommended by dnd-kit for kanban boards).
 */
const makeCollisionDetection = (keyboardDrag: boolean): CollisionDetection => (args) => {
  const kindOf = (id: string | number) =>
    (args.droppableContainers.find((c) => c.id === id)?.data.current as DragData | undefined)?.type;
  const only = (...types: DragData["type"][]) => ({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => {
      const type = (c.data.current as DragData | undefined)?.type;
      return type !== undefined && types.includes(type);
    }),
  });

  if (typeOf(args.active) === "column") return closestCenter(only("column"));

  // Keyboard: the arrow-key helper puts the card's top-left corner exactly on
  // its target, so the target is what lies under that corner (never the card itself).
  const point = keyboardDrag
    ? { x: args.collisionRect.left + 1, y: args.collisionRect.top + 1 }
    : args.pointerCoordinates;
  const hits = pointerWithin({ ...only("card", "column-drop", "column"), pointerCoordinates: point }).filter(
    (hit) => !keyboardDrag || hit.id !== args.active.id,
  );
  // The most precise target wins: a card, then a column's card area, then the column itself (e.g. its header).
  for (const kind of ["card", "column-drop", "column"] as const) {
    const hit = hits.find((h) => kindOf(h.id) === kind);
    if (hit) return [hit];
  }
  return closestCorners(only("card", "column-drop"));
};

/**
 * The board: columns side by side, with drag and drop for both
 * - columns: drag the grip (left / right),
 * - cards: drag the card itself, within a column or into another one.
 * Mouse: drag after moving 4 px (so a click still opens the card).
 * Touch: press and hold briefly (so a swipe still scrolls the board).
 * Keyboard: Tab to a card or grip, Space to pick up, arrow keys, Space to drop, Escape to cancel.
 */
export function BoardColumns({
  boardId,
  columns,
  cards,
  tags,
  textMatchIds,
}: {
  boardId: string;
  columns: Column[];
  cards: CardSummary[];
  tags: TagInfo[];
  /** Ids found by the server's text search, or null when there is no search text. */
  textMatchIds: string[] | null;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const [, startTransition] = useTransition();
  const tagMap = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags]);
  const cardById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);

  // Search and filters come from the address (see filter-bar.tsx).
  const { filters, filtering, visibleIds } = useBoardFilter(cards, textMatchIds);
  const { readOnly } = useBoard();

  // Saved state from the server, shown "optimistically" (already moved) while a save runs;
  // React goes back to the server's version by itself when the save ends or fails.
  const [orderedColumns, setOrderedColumns] = useOptimistic(columns);
  const serverLayout = useMemo(() => layoutOf(columns.map((c) => c.id), cards), [columns, cards]);
  const [savedLayout, setSavedLayout] = useOptimistic(serverLayout);
  // Live layout while a card is being dragged (null when nothing is dragged).
  const [dragLayout, setDragLayout] = useState<Layout | null>(null);
  const layout = dragLayout ?? savedLayout;

  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const dragStart = useRef<{ columnId: string; index: number } | null>(null);
  const [keyboardDrag, setKeyboardDrag] = useState(false);
  const collisionDetection = useMemo(() => makeCollisionDetection(keyboardDrag), [keyboardDrag]);

  // The keyboard helper below runs outside React's render, so it reads the latest layout from refs.
  const layoutRef = useRef(layout);
  const columnIdsRef = useRef<string[]>([]);
  // Layout effect: updated before the browser paints, so a key press never sees an old layout.
  useLayoutEffect(() => {
    layoutRef.current = layout;
    columnIdsRef.current = orderedColumns.map((c) => c.id);
  }, [layout, orderedColumns]);

  /**
   * Arrow keys while a column is picked up: left/right = the next column.
   * While a CARD is picked up: up/down = the card above/below,
   * left/right = the next column's card area. Returns where the card should
   * go (top-left corner), or undefined to stay.
   */
  const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
    const { active, over, droppableRects } = args.context;
    if (!active) return undefined;
    if (typeOf(active) === "column") {
      // dnd-kit's own helper would also aim at the cards inside the column, so
      // the first press would go nowhere. Aim at the neighbouring column instead.
      const step = event.code === "ArrowLeft" ? -1 : event.code === "ArrowRight" ? 1 : 0;
      if (step === 0) return undefined;
      const ids = columnIdsRef.current;
      const neighbour = ids[ids.indexOf(String(over?.id ?? active.id)) + step];
      const target = neighbour ? droppableRects.get(neighbour) : undefined;
      if (!target) return undefined;
      event.preventDefault(); // arrow keys move the column, not the page
      return { x: target.left, y: target.top };
    }

    const id = String(active.id);
    const current = layoutRef.current;
    const columnId = columnOf(current, id);
    if (!columnId) return undefined;
    const list = current[columnId] ?? [];
    const index = list.indexOf(id);

    let targetId: string | undefined;
    if (event.code === "ArrowUp") targetId = list[index - 1];
    if (event.code === "ArrowDown") targetId = list[index + 1];
    if (event.code === "ArrowLeft" || event.code === "ArrowRight") {
      const columnIds = columnIdsRef.current;
      const next = columnIds[columnIds.indexOf(columnId) + (event.code === "ArrowLeft" ? -1 : 1)];
      if (next) targetId = `drop:${next}`;
    }
    const rect = targetId ? droppableRects.get(targetId) : undefined;
    if (!rect) return undefined;
    event.preventDefault(); // arrow keys move the card, not the page
    return { x: rect.left, y: rect.top };
  };

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    // Only Space picks up, so Enter on a card still opens it.
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  /** The column a drop target belongs to (a card, a column's card area, or a column). */
  function targetColumn(current: Layout, over: Over): string | undefined {
    const data = over.data.current as DragData | undefined;
    if (data?.type === "column-drop") return data.columnId;
    if (data?.type === "column") return String(over.id);
    return columnOf(current, String(over.id));
  }

  function onDragStart({ active, activatorEvent }: DragStartEvent) {
    setKeyboardDrag(activatorEvent instanceof KeyboardEvent);
    if (typeOf(active) !== "card") return;
    const id = String(active.id);
    const columnId = columnOf(layout, id);
    if (!columnId) return;
    dragStart.current = { columnId, index: layout[columnId]?.indexOf(id) ?? 0 };
    setDragLayout(layout);
    setActiveCardId(id);
  }

  // A card moved over ANOTHER column: put it into that column right away, so
  // the column opens a gap for it (the dnd-kit pattern for several lists).
  function onDragOver({ active, over }: DragOverEvent) {
    if (typeOf(active) !== "card" || !over) return;
    const id = String(active.id);
    setDragLayout((current) => {
      if (!current) return current;
      const from = columnOf(current, id);
      const to = targetColumn(current, over);
      if (!from || !to || from === to) return current;
      const target = current[to] ?? [];
      const overIndex = target.indexOf(String(over.id));
      return moveCardInLayout(current, id, to, overIndex === -1 ? target.length : overIndex);
    });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (typeOf(active) === "column") {
      endColumnDrag(String(active.id), over);
      return;
    }
    const id = String(active.id);
    const start = dragStart.current;
    let final = dragLayout;
    setDragLayout(null);
    setActiveCardId(null);
    dragStart.current = null;
    if (!final || !over || !start) return;

    // Within one column: drop where the card under the pointer was.
    const columnId = columnOf(final, id);
    if (!columnId) return;
    const overIndex = final[columnId]?.indexOf(String(over.id)) ?? -1;
    if (overIndex !== -1 && String(over.id) !== id) final = moveCardInLayout(final, id, columnId, overIndex);

    const toIndex = final[columnId]?.indexOf(id) ?? 0;
    if (columnId === start.columnId && toIndex === start.index) return; // dropped where it was

    const moved = final;
    const title = cardById.get(id)?.title ?? t.board.cardFallback;
    const columnName = orderedColumns.find((c) => c.id === columnId)?.name ?? t.board.columnFallback;
    startTransition(async () => {
      setSavedLayout(moved);
      const result = await moveCardAction(id, boardId, columnId, toIndex);
      if (result.error) toast({ message: result.error, tone: "error" });
      else
        toast({
          message: columnId === start.columnId ? t.board.cardMoved(title) : t.board.cardMovedTo(title, columnName),
          tone: "default",
          undoTx: result.undoTx,
        });
    });
  }

  function endColumnDrag(id: string, over: Over | null) {
    if (!over || over.id === id) return;
    const from = orderedColumns.findIndex((c) => c.id === id);
    const toIndex = orderedColumns.findIndex((c) => c.id === over.id);
    if (from === -1 || toIndex === -1) return;
    startTransition(async () => {
      setOrderedColumns(arrayMove(orderedColumns, from, toIndex));
      const result = await reorderColumnAction(id, toIndex);
      if (result.error) toast({ message: result.error, tone: "error" });
      else toast({ message: "Column moved.", tone: "default", undoTx: result.undoTx });
    });
  }

  function onDragCancel() {
    setDragLayout(null);
    setActiveCardId(null);
    dragStart.current = null;
  }

  // --- Screen reader announcements -------------------------------------------
  const nameOf = (id: string) =>
    cardById.get(id)?.title ?? orderedColumns.find((c) => c.id === id)?.name ?? t.board.itemFallback;
  function whereIs(id: string, current: Layout) {
    const columnId = columnOf(current, id);
    const list = columnId ? (current[columnId] ?? []) : [];
    const column = orderedColumns.find((c) => c.id === columnId)?.name ?? "";
    return t.board.inColumnAt(column, list.indexOf(id) + 1, list.length);
  }
  const columnPosition = (id: string) =>
    t.board.position(orderedColumns.findIndex((c) => c.id === id) + 1, orderedColumns.length);

  const activeCard = activeCardId ? cardById.get(activeCardId) : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <FilterBar filters={filters} tags={tags} matchCount={visibleIds.size} totalCount={cards.length} dragNote addCardColumnId={readOnly ? undefined : columns[0]?.id} />
      <DndContext
        id={`board-${boardId}`}
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          screenReaderInstructions: {
            draggable: t.board.dragInstructions,
          },
          announcements: {
            onDragStart: ({ active }) =>
              typeOf(active) === "card"
                ? t.board.pickedUpCard(nameOf(String(active.id)))
                : t.board.pickedUpColumn(nameOf(String(active.id))),
            onDragOver: ({ active, over }) => {
              if (!over) return undefined;
              const id = String(active.id);
              return typeOf(active) === "card"
                ? t.board.isWhere(nameOf(id), whereIs(id, layout))
                : t.board.isAt(nameOf(id), columnPosition(String(over.id)));
            },
            onDragEnd: ({ active }) => t.board.dropped(nameOf(String(active.id))),
            onDragCancel: ({ active }) => t.board.cancelled(nameOf(String(active.id))),
          },
        }}
      >
        {/* While filtering, some cards are hidden, so a drop position among the visible
            cards could be wrong: dragging (columns and cards) is switched off. */}
        <SortableContext
          items={orderedColumns.map((c) => c.id)}
          strategy={horizontalListSortingStrategy}
          disabled={filtering || readOnly}
        >
          {/*
            Outer box scrolls sideways; the inner row is as wide as its columns
            (w-max), so they start in line with the board's name and
            scroll when they do not fit.
            "relative" keeps absolutely positioned children (e.g. screen-reader text) inside the scroll area.
          */}
          <div className="relative -mx-4 flex flex-1 snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 pb-2 md:-mx-8 md:snap-none md:px-8">
            <div className="flex w-max gap-3">
              {orderedColumns.map((column, index) => (
                <ColumnView
                  key={column.id}
                  column={column}
                  tint={shownColumnColor(column.color, index, orderedColumns.length)}
                  canRemove={orderedColumns.length > 2}
                  cards={(layout[column.id] ?? []).flatMap((id) => {
                    const card = cardById.get(id);
                    return card && visibleIds.has(id) ? [card] : [];
                  })}
                  filtering={filtering}
                  // Follows the order on screen, so it updates at once when columns are dragged.
                  done={column.id === doneColumnId(orderedColumns.map((c) => c.id))}
                  tags={tagMap}
                  otherColumns={orderedColumns.filter((c) => c.id !== column.id).map(({ id, name }) => ({ id, name }))}
                />
              ))}
              {!readOnly && orderedColumns.length < 12 && <AddColumnTile boardId={boardId} />}
            </div>
          </div>
        </SortableContext>
  
        {/* The card that follows the pointer; it floats above the scroll area so it is never cut off. */}
        <DragOverlay dropAnimation={reducedMotion() ? null : DROP_ANIMATION}>
          {activeCard ? (
            // drag-lift (globals.css): the card grows a little and tilts as it is picked up.
            <div className="drag-lift w-[85vw] max-w-76 cursor-grabbing rounded-xl sm:w-[17.75rem]">
              <CardTile
                card={activeCard}
                tags={tagMap}
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

/** True when the user asked the system for less motion; drags then drop without a glide. */
function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** "+ Add column" at the end of the row; turns into a small name field. */
function AddColumnTile({ boardId }: { boardId: string }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const { run, pending } = useQuickAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("name");
    const name = input instanceof HTMLInputElement ? input.value.trim() : "";
    if (!name) return;
    run(() => createColumnAction(boardId, name), t.board.columnAdded(name), () => setEditing(false));
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="flex h-11 w-[85vw] max-w-76 shrink-0 snap-start items-center justify-center gap-2 rounded-xl border border-dashed text-sm text-muted-foreground hover:bg-muted hover:text-foreground sm:w-56"
      >
        <Plus className="size-4" aria-hidden="true" /> {t.board.addColumn}
      </button>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="flex w-[85vw] max-w-76 shrink-0 snap-start flex-col gap-2 rounded-2xl border bg-background/60 p-3 sm:w-56"
    >
      <Input
        name="name"
        autoFocus
        maxLength={40}
        placeholder={t.board.columnName}
        aria-label={t.board.newColumnName}
        onKeyDown={(event) => event.key === "Escape" && setEditing(false)}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {t.board.add}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
          {t.common.cancel}
        </Button>
      </div>
    </form>
  );
}
