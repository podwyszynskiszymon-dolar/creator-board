"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, type FormEvent, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuickAction } from "@/components/use-quick-action";

import { createColumnAction, deleteColumnAction, renameColumnAction } from "./structure-actions";

type Column = { id: string; name: string };

/**
 * Rename (edit the name, then Enter or click away), remove and add columns.
 * Reordering is done by dragging on the board itself.
 */
export function ColumnsManager({ boardId, columns }: { boardId: string; columns: Column[] }) {
  const { run, pending } = useQuickAction();
  const newName = useRef<HTMLInputElement>(null);
  const canRemove = columns.length > 2;

  function rename(column: Column, value: string) {
    const name = value.trim();
    if (name === column.name) return;
    run(() => renameColumnAction(column.id, name), `Column renamed to "${name}".`);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>, column: Column) {
    if (event.key === "Enter") event.currentTarget.blur();
    if (event.key === "Escape") {
      event.currentTarget.value = column.name;
      event.currentTarget.blur();
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.current?.value.trim() ?? "";
    if (!name) return;
    run(() => createColumnAction(boardId, name), `Column "${name}" added.`, () => {
      if (newName.current) newName.current.value = "";
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {columns.map((column) => (
          <li key={column.id} className="flex items-center gap-2">
            {/* key includes the name so the field resets after a rename or an undo */}
            <Input
              key={`${column.id}:${column.name}`}
              defaultValue={column.name}
              maxLength={40}
              aria-label={`Name of column ${column.name}`}
              onBlur={(event) => rename(column, event.currentTarget.value)}
              onKeyDown={(event) => onKeyDown(event, column)}
              className="h-10 md:h-8"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={pending || !canRemove}
              aria-label={`Remove column ${column.name}`}
              title={canRemove ? "Remove (only when empty)" : "A board needs at least 2 columns"}
              onClick={() => run(() => deleteColumnAction(column.id), `Column "${column.name}" removed.`)}
              className="size-10 md:size-8"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex items-center gap-2">
        <Input ref={newName} placeholder="New column name" maxLength={40} aria-label="New column name" className="h-10 md:h-8" />
        <Button type="submit" variant="outline" disabled={pending} className="h-10 md:h-8">
          <Plus aria-hidden="true" /> Add
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        2–12 columns. A column can only be removed when it has no cards. Drag columns on the board to reorder them.
      </p>
    </div>
  );
}
