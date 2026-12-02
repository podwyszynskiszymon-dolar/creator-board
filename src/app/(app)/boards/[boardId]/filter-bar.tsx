"use client";

import { Menu } from "@base-ui/react/menu";
import { Check, ChevronDown, Loader2, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { TagChip } from "@/components/card-badges";
import {
  DUE_FILTERS,
  isFiltering,
  MAX_QUERY_LENGTH,
  NO_FILTERS,
  withFilters,
  type BoardFilters,
  type DueFilter,
} from "@/lib/board-filters";
import { PRIORITIES, type Priority } from "@/lib/schemas/cards";
import { hrefWith } from "@/lib/url-params";
import { cn } from "@/lib/utils";

import type { TagInfo } from "./card-tile";

const PRIORITY_LABEL: Record<Priority, string> = { none: "No priority", low: "Low", medium: "Medium", high: "High" };
const DUE_LABEL: Record<DueFilter, string> = { overdue: "Overdue", soon: "Due within 2 days", none: "No due date" };

/** Wait this long after the last key press before searching (one request instead of one per letter). */
const SEARCH_DELAY_MS = 300;

/**
 * Search box and filters above the board. Everything lives in the address:
 * - the search text needs the server (descriptions and checklists are searched
 *   in the database), so it goes through the router, which reloads the page data;
 * - the other filters only hide cards that are already loaded, so they just
 *   update the address in place (no request; Next.js keeps useSearchParams in sync).
 */
export function FilterBar({
  filters,
  tags,
  matchCount,
  totalCount,
  dragNote = false,
  addCardColumnId,
}: {
  filters: BoardFilters;
  tags: TagInfo[];
  matchCount: number;
  totalCount: number;
  /** Explain that drag and drop is off while filtering (Board view only). */
  dragNote?: boolean;
  /** Where the "Add card" button puts a new card (the first column); none = no button. */
  addCardColumnId?: string | undefined;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [searching, startSearch] = useTransition();
  const [text, setText] = useState(filters.q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filtering = isFiltering(filters);

  function hrefFor(next: BoardFilters) {
    const query = withFilters(new URLSearchParams(window.location.search), next).toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  /** Filters other than the text: update the address in place. */
  function apply(next: BoardFilters) {
    window.history.replaceState(null, "", hrefFor(next));
  }

  /** Search text: ask the server again (after a short pause while typing). */
  function search(q: string, delay = SEARCH_DELAY_MS) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      startSearch(() => router.replace(hrefFor({ ...filters, q: q.trim() }), { scroll: false }));
    }, delay);
  }
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function toggle<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  }

  function clearAll() {
    setText("");
    if (timer.current) clearTimeout(timer.current);
    startSearch(() => router.replace(hrefFor(NO_FILTERS), { scroll: false }));
  }

  return (
    <div className="flex flex-col gap-2" role="search" aria-label="Search and filter cards">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={text}
            maxLength={MAX_QUERY_LENGTH}
            onChange={(e) => {
              setText(e.currentTarget.value);
              search(e.currentTarget.value);
            }}
            onKeyDown={(e) => e.key === "Enter" && search(e.currentTarget.value, 0)}
            placeholder="Search cards…"
            aria-label="Search cards by title, description or checklist"
            className="h-10 w-full rounded-xl border bg-card pr-9 pl-9 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
          />
          {searching ? (
            <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Searching" />
          ) : (
            text && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setText("");
                  search("", 0);
                }}
                className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )
          )}
        </div>

        <FilterMenu label="Priority" count={filters.priorities.length}>
          {PRIORITIES.map((priority) => (
            <CheckItem
              key={priority}
              checked={filters.priorities.includes(priority)}
              onChange={() => apply({ ...filters, priorities: toggle(filters.priorities, priority) })}
            >
              {PRIORITY_LABEL[priority]}
            </CheckItem>
          ))}
        </FilterMenu>

        <FilterMenu label="Tags" count={filters.tagIds.length} disabled={tags.length === 0}>
          {tags.map((tag) => (
            <CheckItem
              key={tag.id}
              checked={filters.tagIds.includes(tag.id)}
              onChange={() => apply({ ...filters, tagIds: toggle(filters.tagIds, tag.id) })}
            >
              <TagChip name={tag.name} color={tag.color} />
            </CheckItem>
          ))}
        </FilterMenu>

        <FilterMenu label="Due" count={filters.due.length}>
          {DUE_FILTERS.map((due) => (
            <CheckItem key={due} checked={filters.due.includes(due)} onChange={() => apply({ ...filters, due: toggle(filters.due, due) })}>
              {DUE_LABEL[due]}
            </CheckItem>
          ))}
        </FilterMenu>

        <button
          type="button"
          aria-pressed={filters.blocked}
          onClick={() => apply({ ...filters, blocked: !filters.blocked })}
          className={cn(CHIP, filters.blocked && CHIP_ON)}
        >
          Blocked
        </button>

        {filtering && (
          <button
            type="button"
            onClick={clearAll}
            className="flex h-10 items-center gap-1 rounded-xl px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="size-4" aria-hidden="true" /> Clear
          </button>
        )}

        {addCardColumnId && (
          <Link
            href={hrefWith(pathname, searchParams, { new: addCardColumnId, card: null })}
            scroll={false}
            data-add-card={addCardColumnId}
            className="ml-auto inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Plus className="size-4" aria-hidden="true" /> Add card
          </Link>
        )}
      </div>

      {filtering && (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          <span className="font-medium text-foreground">
            {matchCount} of {totalCount}
          </span>{" "}
          {totalCount === 1 ? "card matches" : "cards match"}
          {dragNote &&
            " · Drag and drop is off while filtering, so cards can't land next to a hidden card. Clear the filters to move cards."}
        </p>
      )}

      {/* Nothing matches: offer the way out right here, not only in the bar above. */}
      {filtering && matchCount === 0 && totalCount > 0 && !searching && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-8 text-center text-sm text-muted-foreground">
          <p>No cards match these filters.</p>
          <button
            type="button"
            onClick={clearAll}
            className="flex h-10 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring md:h-9"
          >
            <X className="size-4" aria-hidden="true" /> Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

const CHIP =
  "flex h-10 items-center gap-1.5 rounded-xl border bg-card px-3.5 text-sm shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";
const CHIP_ON = "border-primary/50 bg-primary/10 text-primary hover:bg-primary/15";

/** A dropdown of checkboxes; the button shows how many are picked. */
function FilterMenu({
  label,
  count,
  disabled,
  children,
}: {
  label: string;
  count: number;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger disabled={disabled} className={cn(CHIP, count > 0 && CHIP_ON, "data-popup-open:bg-muted")}>
        {label}
        {count > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums">
            <span className="sr-only">, selected: </span>
            {count}
          </span>
        )}
        <ChevronDown className="size-3.5" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} align="start" className="z-50 outline-none">
          <Menu.Popup className="max-h-80 min-w-48 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
            {children}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function CheckItem({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <Menu.CheckboxItem
      checked={checked}
      onCheckedChange={onChange}
      // Stay open, so several values can be picked in a row.
      closeOnClick={false}
      className="grid cursor-pointer grid-cols-[1rem_1fr] items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-muted"
    >
      <Menu.CheckboxItemIndicator className="col-start-1">
        <Check className="size-4" aria-hidden="true" />
      </Menu.CheckboxItemIndicator>
      <span className="col-start-2">{children}</span>
    </Menu.CheckboxItem>
  );
}
