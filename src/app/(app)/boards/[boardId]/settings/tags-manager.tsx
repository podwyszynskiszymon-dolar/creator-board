"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, type FormEvent, type KeyboardEvent } from "react";

import { AppSelect, type SelectOption } from "@/components/app-select";
import { DOT_COLOR } from "@/components/board-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";
import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";
import { cn } from "@/lib/utils";

import { createTagAction, deleteTagAction, updateTagAction } from "./structure-actions";

type Tag = { id: string; name: string; color: string };

function colorOptions(names: Record<PaletteColor, string>): SelectOption[] {
  return PALETTE.map((color) => ({ value: color, label: names[color], dot: DOT_COLOR[color] }));
}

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
  const { t } = useI18n();
  const COLOR_OPTIONS = colorOptions(t.colors);
  const colorName = (color: string) => COLOR_OPTIONS.find((option) => option.value === color)?.label ?? color;
  const { run, pending } = useQuickAction();
  const newName = useRef<HTMLInputElement>(null);
  const newColor = useRef<string>("slate");

  function rename(tag: Tag, value: string) {
    const name = value.trim();
    if (name === tag.name) return;
    run(() => updateTagAction(tag.id, { name }), t.boardSettings.tagRenamed(name));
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
    const color = newColor.current;
    if (!name) return;
    run(() => createTagAction(boardId, name, color), t.boardSettings.tagAdded(name), () => {
      if (newName.current) newName.current.value = "";
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {tags.length === 0 && <p className="text-sm text-muted-foreground">{t.boardSettings.noTags}</p>}
      <ul className="flex flex-col gap-2">
        {tags.map((tag) => (
          <li key={tag.id} className="flex items-center gap-2">
            <Swatch color={tag.color} />
            <Input
              key={`${tag.id}:${tag.name}`}
              defaultValue={tag.name}
              maxLength={30}
              aria-label={t.boardSettings.tagNameLabel(tag.name)}
              onBlur={(event) => rename(tag, event.currentTarget.value)}
              onKeyDown={(event) => onKeyDown(event, tag)}
              className="h-10 md:h-8"
            />
            <AppSelect
              key={`${tag.id}:${tag.color}`}
              defaultValue={tag.color}
              ariaLabel={t.boardSettings.tagColorLabel(tag.name)}
              disabled={pending}
              options={COLOR_OPTIONS}
              onValueChange={(color) =>
                run(() => updateTagAction(tag.id, { color }), t.boardSettings.tagColored(tag.name, colorName(color)))
              }
              className="w-32 shrink-0"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={pending}
              aria-label={t.boardSettings.removeTagLabel(tag.name)}
              title={t.boardSettings.removeTagTitle}
              onClick={() => run(() => deleteTagAction(tag.id), t.boardSettings.tagRemoved(tag.name))}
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
          placeholder={t.boardSettings.newTagPlaceholder}
          maxLength={30}
          aria-label={t.boardSettings.newTagName}
          className="h-10 min-w-40 flex-1 md:h-8"
        />
        <AppSelect
          defaultValue="slate"
          ariaLabel={t.boardSettings.newTagColor}
          options={COLOR_OPTIONS}
          onValueChange={(color) => {
            newColor.current = color;
          }}
          className="w-32"
        />
        <Button type="submit" variant="outline" disabled={pending} className="h-10 md:h-8">
          <Plus aria-hidden="true" /> {t.board.add}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">{t.boardSettings.tagsHint}</p>
    </div>
  );
}
