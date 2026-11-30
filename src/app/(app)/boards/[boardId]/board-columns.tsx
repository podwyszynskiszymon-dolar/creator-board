"use client";

import { arrayMove } from "@dnd-kit/sortable";
import { useOptimistic, useTransition } from "react";

import { DragHandle, SortableArea, useSortableItem } from "@/components/sortable";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/utils";

import { reorderColumnAction } from "../actions";

type Column = { id: string; name: string };

/** The board's columns side by side; drag a column's grip to reorder it. */
export function BoardColumns({ boardId, columns }: { boardId: string; columns: Column[] }) {
  const [ordered, setOrdered] = useOptimistic(columns);
  const [, startTransition] = useTransition();
  const toast = useToast();

  function reorder(id: string, toIndex: number) {
    const from = ordered.findIndex((c) => c.id === id);
    startTransition(async () => {
      setOrdered(arrayMove(ordered, from, toIndex));
      const result = await reorderColumnAction(id, toIndex);
      if (result.error) toast({ message: result.error, tone: "error" });
      else toast({ message: "Column moved.", tone: "default", undoTx: result.undoTx });
    });
  }

  return (
    <SortableArea
      id={`columns-${boardId}`}
      ids={ordered.map((c) => c.id)}
      direction="horizontal"
      itemLabel="column"
      nameOf={(id) => ordered.find((c) => c.id === id)?.name ?? "column"}
      onReorder={reorder}
    >
      {/*
        Outer box scrolls sideways; the inner row is as wide as its columns
        (w-max) and centered with mx-auto. So the columns sit in the middle
        when they fit, and scroll normally (starting at the left) when they don't.
      */}
      <div className="flex flex-1 snap-x snap-mandatory overflow-x-auto pb-2 md:snap-none">
        <div className="mx-auto flex w-max gap-4">
          {ordered.map((column) => (
            <ColumnView key={column.id} column={column} />
          ))}
        </div>
      </div>
    </SortableArea>
  );
}

function ColumnView({ column }: { column: Column }) {
  const { ref, style, isDragging, handleRef, handleProps } = useSortableItem(column.id);
  return (
    <section
      ref={ref}
      style={style}
      aria-label={column.name}
      className={cn(
        "flex w-[85vw] max-w-72 shrink-0 snap-start flex-col gap-3 rounded-xl border bg-background/60 p-3 sm:w-72",
        isDragging && "z-10 shadow-lg ring-2 ring-primary/40",
      )}
    >
      <h2 className="flex items-center gap-1 text-sm font-medium">
        <DragHandle label={`Reorder column ${column.name}`} handleRef={handleRef} handleProps={handleProps} />
        <span className="flex-1 truncate">{column.name}</span>
        <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground tabular-nums">0</span>
      </h2>
      <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">No cards yet</p>
    </section>
  );
}
