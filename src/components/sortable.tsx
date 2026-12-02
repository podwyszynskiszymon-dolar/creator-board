"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Drag-and-drop reordering (dnd-kit), shared by the sidebar boards and the
 * board columns. Each item has a small grip "handle":
 * - mouse: drag the handle
 * - touch: drag the handle (the rest of the page still scrolls normally)
 * - keyboard: Tab to the handle, Space to pick up, arrow keys to move,
 *   Space to drop, Escape to cancel. Screen readers announce each step.
 */

type SortableAreaProps = {
  /** Stable id so server and browser render the same accessibility ids. */
  id: string;
  ids: string[];
  direction: "vertical" | "horizontal";
  /** What is being moved, for screen reader announcements ("board", "column"). */
  itemLabel: string;
  /** Called when an item was dropped at a new place (0 = first). */
  onReorder: (id: string, toIndex: number) => void;
  /** Turns an item id into its visible name, for announcements. */
  nameOf: (id: string) => string;
  children: ReactNode;
};

export function SortableArea({ id, ids, direction, itemLabel, onReorder, nameOf, children }: SortableAreaProps) {
  const sensors = useSensors(
    // A few pixels of movement before dragging starts, so a click stays a click.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const toIndex = ids.indexOf(String(over.id));
    if (toIndex !== -1) onReorder(String(active.id), toIndex);
  }

  const position = (overId: string | number | undefined) =>
    overId === undefined ? "" : `position ${ids.indexOf(String(overId)) + 1} of ${ids.length}`;

  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{
        screenReaderInstructions: {
          draggable: `To move a ${itemLabel}, press Space, use the arrow keys, then press Space again to drop it, or Escape to cancel.`,
        },
        announcements: {
          onDragStart: ({ active }) => `Picked up ${itemLabel} ${nameOf(String(active.id))}.`,
          onDragOver: ({ active, over }) =>
            over ? `${nameOf(String(active.id))} is now at ${position(over.id)}.` : undefined,
          onDragEnd: ({ active, over }) =>
            over ? `Dropped ${nameOf(String(active.id))} at ${position(over.id)}.` : `Dropped ${nameOf(String(active.id))}.`,
          onDragCancel: ({ active }) => `Cancelled. ${nameOf(String(active.id))} was not moved.`,
        },
      }}
    >
      <SortableContext
        items={ids}
        strategy={direction === "vertical" ? verticalListSortingStrategy : horizontalListSortingStrategy}
      >
        {children}
      </SortableContext>
    </DndContext>
  );
}

/**
 * Makes one item draggable. Spread `handleProps` on the grip handle.
 * `data` tells items apart when one drag area holds several kinds (the board: columns and cards).
 */
export function useSortableItem(id: string, data?: Record<string, unknown>) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id, data });
  return {
    ref: setNodeRef,
    // Applied by React through the DOM (not as HTML), which the CSP allows.
    style: { transform: CSS.Translate.toString(transform), transition },
    isDragging,
    handleRef: setActivatorNodeRef,
    handleProps: { ...attributes, ...listeners },
  };
}

/** The grip handle shown on each draggable item. */
export function DragHandle({
  label,
  handleRef,
  handleProps,
  className,
}: {
  label: string;
  handleRef: (element: HTMLElement | null) => void;
  handleProps: Record<string, unknown>;
  className?: string;
}) {
  return (
    <button
      type="button"
      ref={handleRef}
      aria-label={label}
      {...handleProps}
      className={cn(
        "flex shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing",
        // Bigger touch target on phones.
        "size-10 md:size-7",
        className,
      )}
    >
      <GripVertical className="size-4" aria-hidden="true" />
    </button>
  );
}
