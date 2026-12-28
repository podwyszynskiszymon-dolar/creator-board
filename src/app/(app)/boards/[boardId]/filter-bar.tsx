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
} from "@/lib/board-filters";
import { useI18n } from "@/i18n/client";
import { PRIORITIES } from "@/lib/schemas/cards";
import { hrefWith, pushQueryOnClick } from "@/lib/url-params";
import { cn } from "@/lib/utils";
import { POPUP } from "@/components/ui/menu-styles";

import type { TagInfo } from "./card-tile";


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
  const { t } = useI18n();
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
    <div className="flex flex-col gap-2" role="search" aria-label={t.board.searchAndFilter}>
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
            placeholder={t.board.searchPlaceholder}
            aria-label={t.board.searchLabel}
            className="h-10 w-full rounded-full bg-card dark:border pr-9 pl-9 text-sm shadow-panel outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
          />
          {searching ? (
            <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label={t.board.searching} />
          ) : (
            text && (
              <button
                type="button"
                aria-label={t.board.clearSearch}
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

        <FilterMenu label={t.board.priority} count={filters.priorities.length}>
          {PRIORITIES.map((priority) => (
            <CheckItem
              key={priority}
              checked={filters.priorities.includes(priority)}
              onChange={() => apply({ ...filters, priorities: toggle(filters.priorities, priority) })}
            >
              {t.badges.priorityOption[priority]}
            </CheckItem>
          ))}
        </FilterMenu>

        <FilterMenu label={t.board.tags} count={filters.tagIds.length} disabled={tags.length === 0}>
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

        <FilterMenu label={t.board.due} count={filters.due.length}>
          {DUE_FILTERS.map((due) => (
            <CheckItem key={due} checked={filters.due.includes(due)} onChange={() => apply({ ...filters, due: toggle(filters.due, due) })}>
              {t.board.dueFilter[due]}
            </CheckItem>
          ))}
        </FilterMenu>

        <button
          type="button"
          aria-pressed={filters.blocked}
          onClick={() => apply({ ...filters, blocked: !filters.blocked })}
          className={cn(CHIP, filters.blocked && CHIP_ON)}
        >
          {t.board.blocked}
        </button>

        {filtering && (
          <button
            type="button"
            onClick={clearAll}
            className="flex h-10 items-center gap-1 rounded-xl px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="size-4" aria-hidden="true" /> {t.board.clear}
          </button>
        )}

        {addCardColumnId && (
          <Link
            href={hrefWith(pathname, searchParams, { new: addCardColumnId, card: null })}
            scroll={false}
            onClick={(event) => pushQueryOnClick(event, { new: addCardColumnId, card: null })}
            data-add-card={addCardColumnId}
            className="ml-auto inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Plus className="size-4" aria-hidden="true" /> {t.board.addCard}
          </Link>
        )}
      </div>

      {filtering && (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          <span className="font-medium text-foreground">
            {t.board.matchCount(matchCount, totalCount)}
          </span>{" "}
          {t.board.matchSuffix(totalCount)}
          {dragNote && t.board.dragNote}
        </p>
      )}

      {/* Nothing matches: offer the way out right here, not only in the bar above. */}
      {filtering && matchCount === 0 && totalCount > 0 && !searching && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-8 text-center text-sm text-muted-foreground">
          <p>{t.board.noMatches}</p>
          <button
            type="button"
            onClick={clearAll}
            className="flex h-10 items-center gap-1.5 rounded-full bg-card shadow-panel dark:border px-3 text-sm font-medium text-foreground hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring md:h-9"
          >
            <X className="size-4" aria-hidden="true" /> {t.board.clearFilters}
          </button>
        </div>
      )}
    </div>
  );
}

const CHIP =
  "flex h-10 items-center gap-1.5 rounded-full bg-card dark:border px-3.5 text-sm shadow-panel transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";
const CHIP_ON = "border-transparent bg-ink text-ink-foreground hover:bg-ink/90";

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
          <Menu.Popup className={cn(POPUP, "max-h-80 min-w-48 overflow-y-auto")}>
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
      className="grid cursor-pointer grid-cols-[1rem_1fr] items-center gap-2 rounded-xl px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-muted"
    >
      <Menu.CheckboxItemIndicator className="col-start-1">
        <Check className="size-4" aria-hidden="true" />
      </Menu.CheckboxItemIndicator>
      <span className="col-start-2">{children}</span>
    </Menu.CheckboxItem>
  );
}
