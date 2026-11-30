"use client";

import { Menu } from "@base-ui/react/menu";
import { Check, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";

import { DOT_COLOR } from "@/components/board-icon";
import { DragHandle, useSortableItem } from "@/components/sortable";
import { useQuickAction } from "@/components/use-quick-action";
import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";
import { cn } from "@/lib/utils";

import { deleteColumnAction, updateColumnAction } from "./settings/structure-actions";

export type Column = { id: string; name: string; color: string | null };

/** Colored top edge of a column. Literal class names so Tailwind includes them. */
const TOP_EDGE: Record<PaletteColor, string> = {
  slate: "border-t-slate-500",
  red: "border-t-red-500",
  orange: "border-t-orange-500",
  amber: "border-t-amber-500",
  green: "border-t-green-600",
  teal: "border-t-teal-600",
  blue: "border-t-blue-500",
  indigo: "border-t-indigo-500",
  violet: "border-t-violet-500",
  pink: "border-t-pink-500",
};

function isColor(value: string | null): value is PaletteColor {
  return value !== null && (PALETTE as readonly string[]).includes(value);
}

/**
 * One column on the board:
 * - drag the grip to reorder
 * - click the name to rename it (Enter saves, Escape cancels)
 * - "…" menu: rename, color, remove
 */
export function ColumnView({ column, canRemove }: { column: Column; canRemove: boolean }) {
  const { ref, style, isDragging, handleRef, handleProps } = useSortableItem(column.id);
  const { run, pending } = useQuickAction();
  const [editing, setEditing] = useState(false);
  const color = isColor(column.color) ? column.color : null;

  function saveName(value: string) {
    setEditing(false);
    const name = value.trim();
    if (!name || name === column.name) return;
    run(() => updateColumnAction(column.id, { name }), `Column renamed to "${name}".`);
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
      next ? `Column "${column.name}" is now ${next}.` : `Color removed from "${column.name}".`,
    );
  }

  return (
    <section
      ref={ref}
      style={style}
      aria-label={column.name}
      className={cn(
        "flex w-[85vw] max-w-72 shrink-0 snap-start flex-col gap-3 rounded-xl border bg-background/60 p-3 sm:w-72",
        color && cn("border-t-4", TOP_EDGE[color]),
        isDragging && "z-10 shadow-lg ring-2 ring-primary/40",
      )}
    >
      <h2 className="flex items-center gap-1 text-sm font-medium">
        <DragHandle label={`Reorder column ${column.name}`} handleRef={handleRef} handleProps={handleProps} />
        {editing ? (
          <input
            autoFocus
            defaultValue={column.name}
            maxLength={40}
            aria-label={`New name for column ${column.name}`}
            onBlur={(event) => saveName(event.currentTarget.value)}
            onKeyDown={onKeyDown}
            className="h-7 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Click to rename"
            aria-label={`${column.name}, click to rename`}
            className="min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            {column.name}
          </button>
        )}
        <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground tabular-nums">0</span>
        <ColumnMenu
          columnName={column.name}
          color={color}
          canRemove={canRemove}
          disabled={pending}
          onRename={() => setEditing(true)}
          onColor={setColor}
          onRemove={() => run(() => deleteColumnAction(column.id), `Column "${column.name}" removed.`)}
        />
      </h2>
      <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">No cards yet</p>
    </section>
  );
}

const ITEM =
  "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-disabled:opacity-50 data-highlighted:bg-muted";

/**
 * The "…" menu (Base UI Menu: keyboard navigation, focus handling and screen
 * reader support built in; positioned with JavaScript, which our CSP allows).
 */
function ColumnMenu({
  columnName,
  color,
  canRemove,
  disabled,
  onRename,
  onColor,
  onRemove,
}: {
  columnName: string;
  color: PaletteColor | null;
  canRemove: boolean;
  disabled: boolean;
  onRename: () => void;
  onColor: (color: PaletteColor | null) => void;
  onRemove: () => void;
}) {
  // After "Rename", focus must stay in the name field instead of jumping back
  // to the "…" button (which would close the field straight away).
  const renaming = useRef(false);

  return (
    <Menu.Root>
      <Menu.Trigger
        disabled={disabled}
        aria-label={`Options for column ${columnName}`}
        className="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-muted md:size-6"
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
            className="w-52 origin-[var(--transform-origin)] rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg outline-none transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <Menu.Item
              className={ITEM}
              onClick={() => {
                renaming.current = true;
                onRename();
              }}
            >
              <Pencil className="size-4" aria-hidden="true" /> Rename
            </Menu.Item>

            <Menu.Separator className="my-1 h-px bg-border" />
            <Menu.Group>
              <Menu.GroupLabel className="px-2 py-1 text-xs text-muted-foreground">Color</Menu.GroupLabel>
              <Menu.RadioGroup
                value={color ?? "none"}
                onValueChange={(value: string) => onColor(value === "none" ? null : (value as PaletteColor))}
                className="grid grid-cols-6 gap-1 px-2 pb-1"
              >
                <Menu.RadioItem
                  value="none"
                  closeOnClick
                  aria-label="No color"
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
                    aria-label={option}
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
            <Menu.Item className={cn(ITEM, "text-destructive")} disabled={!canRemove} onClick={onRemove}>
              <Trash2 className="size-4" aria-hidden="true" />
              {canRemove ? "Remove column" : "Remove (needs 3+ columns)"}
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
