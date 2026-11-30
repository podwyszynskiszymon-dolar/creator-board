"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, type FormEvent, type KeyboardEvent } from "react";

import { DOT_COLOR } from "@/components/board-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuickAction } from "@/components/use-quick-action";
import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";
import { cn } from "@/lib/utils";

import { createTagAction, deleteTagAction, updateTagAction } from "./structure-actions";

type Tag = { id: string; name: string; color: string };

const SELECT =
  "h-10 rounded-lg border border-input bg-transparent px-2 text-sm capitalize outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-8";

function Swatch({ color }: { color: string }) {
  const known = (PALETTE as readonly string[]).includes(color);
  return (
    <span
      aria-hidden="true"
      className={cn("size-3 shrink-0 rounded-full", known ? DOT_COLOR[color as PaletteColor] : "bg-muted")}
    />
  );
}

/** Tags belong to this board: rename, recolor, remove (also from cards), add. */
export function TagsManager({ boardId, tags }: { boardId: string; tags: Tag[] }) {
  const { run, pending } = useQuickAction();
  const newName = useRef<HTMLInputElement>(null);
  const newColor = useRef<HTMLSelectElement>(null);

  function rename(tag: Tag, value: string) {
    const name = value.trim();
    if (name === tag.name) return;
    run(() => updateTagAction(tag.id, { name }), `Tag renamed to "${name}".`);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>, tag: Tag) {
    if (event.key === "Enter") event.currentTarget.blur();
    if (event.key === "Escape") {
      event.currentTarget.value = tag.name;
      event.currentTarget.blur();
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.current?.value.trim() ?? "";
    const color = newColor.current?.value ?? "slate";
    if (!name) return;
    run(() => createTagAction(boardId, name, color), `Tag "${name}" added.`, () => {
      if (newName.current) newName.current.value = "";
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {tags.length === 0 && <p className="text-sm text-muted-foreground">No tags yet.</p>}
      <ul className="flex flex-col gap-2">
        {tags.map((tag) => (
          <li key={tag.id} className="flex items-center gap-2">
            <Swatch color={tag.color} />
            <Input
              key={`${tag.id}:${tag.name}`}
              defaultValue={tag.name}
              maxLength={30}
              aria-label={`Name of tag ${tag.name}`}
              onBlur={(event) => rename(tag, event.currentTarget.value)}
              onKeyDown={(event) => onKeyDown(event, tag)}
              className="h-10 md:h-8"
            />
            <select
              key={`${tag.id}:${tag.color}`}
              defaultValue={tag.color}
              aria-label={`Color of tag ${tag.name}`}
              disabled={pending}
              onChange={(event) => {
                const color = event.currentTarget.value;
                run(() => updateTagAction(tag.id, { color }), `Tag "${tag.name}" is now ${color}.`);
              }}
              className={SELECT}
            >
              {PALETTE.map((color) => (
                <option key={color} value={color}>
                  {color}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={pending}
              aria-label={`Remove tag ${tag.name}`}
              title="Remove from the board and its cards"
              onClick={() => run(() => deleteTagAction(tag.id), `Tag "${tag.name}" removed.`)}
              className="size-10 shrink-0 md:size-8"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex flex-wrap items-center gap-2">
        <Input
          ref={newName}
          placeholder="New tag, e.g. combat"
          maxLength={30}
          aria-label="New tag name"
          className="h-10 min-w-40 flex-1 md:h-8"
        />
        <select ref={newColor} defaultValue="slate" aria-label="New tag color" className={SELECT}>
          {PALETTE.map((color) => (
            <option key={color} value={color}>
              {color}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline" disabled={pending} className="h-10 md:h-8">
          <Plus aria-hidden="true" /> Add
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">Up to 30 tags per board. Names are unique on a board.</p>
    </div>
  );
}
