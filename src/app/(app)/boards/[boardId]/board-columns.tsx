"use client";

import { arrayMove } from "@dnd-kit/sortable";
import { Plus, Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition, type FormEvent } from "react";

import { DragHandle, SortableArea, useSortableItem } from "@/components/sortable";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuickAction } from "@/components/use-quick-action";
import { cn } from "@/lib/utils";

import { reorderColumnAction } from "../actions";

import { createColumnAction, deleteColumnAction } from "./settings/structure-actions";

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
            <ColumnView key={column.id} column={column} canRemove={ordered.length > 2} />
          ))}
          {ordered.length < 12 && <AddColumnTile boardId={boardId} />}
        </div>
      </div>
    </SortableArea>
  );
}

/** "+ Add column" at the end of the row; turns into a small name field. */
function AddColumnTile({ boardId }: { boardId: string }) {
  const [editing, setEditing] = useState(false);
  const { run, pending } = useQuickAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("name");
    const name = input instanceof HTMLInputElement ? input.value.trim() : "";
    if (!name) return;
    run(() => createColumnAction(boardId, name), `Column "${name}" added.`, () => setEditing(false));
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="flex h-12 w-[85vw] max-w-72 shrink-0 snap-start items-center justify-center gap-2 rounded-xl border border-dashed text-sm text-muted-foreground hover:bg-muted hover:text-foreground sm:w-56"
      >
        <Plus className="size-4" aria-hidden="true" /> Add column
      </button>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="flex w-[85vw] max-w-72 shrink-0 snap-start flex-col gap-2 rounded-xl border bg-background/60 p-3 sm:w-56"
    >
      <Input
        name="name"
        autoFocus
        maxLength={40}
        placeholder="Column name"
        aria-label="New column name"
        onKeyDown={(event) => event.key === "Escape" && setEditing(false)}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          Add
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ColumnView({ column, canRemove }: { column: Column; canRemove: boolean }) {
  const { ref, style, isDragging, handleRef, handleProps } = useSortableItem(column.id);
  const { run, pending } = useQuickAction();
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
        <button
          type="button"
          disabled={pending || !canRemove}
          aria-label={`Remove column ${column.name}`}
          title={canRemove ? "Remove column (only when empty)" : "A board needs at least 2 columns"}
          onClick={() => run(() => deleteColumnAction(column.id), `Column "${column.name}" removed.`)}
          className="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40 md:size-6"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </h2>
      <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">No cards yet</p>
    </section>
  );
}
