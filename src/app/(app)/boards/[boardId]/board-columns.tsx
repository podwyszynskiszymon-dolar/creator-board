"use client";

import { arrayMove } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useMemo, useOptimistic, useState, useTransition, type FormEvent } from "react";

import { SortableArea } from "@/components/sortable";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuickAction } from "@/components/use-quick-action";

import { reorderColumnAction } from "../actions";

import type { CardSummary } from "@/server/services/cards";

import type { TagInfo } from "./card-tile";
import { ColumnView, type Column } from "./column-view";
import { createColumnAction } from "./settings/structure-actions";

/** The board's columns side by side; drag a column's grip to reorder it. */
export function BoardColumns({
  boardId,
  columns,
  cards,
  tags,
}: {
  boardId: string;
  columns: Column[];
  cards: CardSummary[];
  tags: TagInfo[];
}) {
  const [ordered, setOrdered] = useOptimistic(columns);
  const tagMap = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags]);
  const cardsByColumn = useMemo(() => {
    const groups = new Map<string, CardSummary[]>();
    for (const card of cards) {
      if (!card.columnId) continue;
      const list = groups.get(card.columnId) ?? [];
      list.push(card);
      groups.set(card.columnId, list);
    }
    return groups;
  }, [cards]);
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
      {/* "relative" keeps absolutely positioned children (e.g. screen-reader text) inside the scroll area. */}
      <div className="relative flex flex-1 snap-x snap-mandatory overflow-x-auto pb-2 md:snap-none">
        <div className="mx-auto flex w-max gap-4">
          {ordered.map((column) => (
            <ColumnView
              key={column.id}
              boardId={boardId}
              column={column}
              canRemove={ordered.length > 2}
              cards={cardsByColumn.get(column.id) ?? []}
              tags={tagMap}
              otherColumns={ordered.filter((c) => c.id !== column.id).map(({ id, name }) => ({ id, name }))}
            />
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

