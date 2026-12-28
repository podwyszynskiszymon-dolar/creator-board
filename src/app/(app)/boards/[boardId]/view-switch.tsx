"use client";

import { CalendarRange, Columns3, List, Table2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { ActivePill } from "@/components/ui/active-pill";
import { useI18n } from "@/i18n/client";
import { BOARD_VIEWS, parseBoardView, type BoardView } from "@/lib/board-view";
import { hrefWith } from "@/lib/url-params";
import { cn } from "@/lib/utils";

const VIEW_ICON: Record<BoardView, LucideIcon> = {
  board: Columns3,
  list: List,
  table: Table2,
  timeline: CalendarRange,
};

/**
 * Board | List | Table | Timeline tabs. Built in the browser from the live
 * address, because filters change the address without asking the server; the
 * links must keep them.
 */
export function ViewSwitch() {
  const { t } = useI18n();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const view = parseBoardView(searchParams.get("view"));
  const href = (target: BoardView) =>
    hrefWith(pathname, searchParams, { view: target === "board" ? null : target, card: null, new: null });

  return (
    <nav aria-label={t.board.viewNav} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
      <div className="flex w-max gap-1 rounded-full bg-card p-1 shadow-panel dark:border">
        {BOARD_VIEWS.map((target) => {
          const Icon = VIEW_ICON[target];
          const label = t.board.views[target];
          const active = target === view;
          return (
            <Link
              key={target}
              href={href(target)}
              aria-current={active ? "page" : undefined}
              className={cn(
                // Small phones: the views you are not on show only their icon, so all four fit.
                "relative isolate flex h-10 min-w-10 items-center justify-center gap-2 rounded-full px-3 text-sm sm:px-4 text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring md:h-9",
                active && "font-medium text-ink-foreground hover:text-ink-foreground",
              )}
            >
              {active && <ActivePill name="view-pill" />}
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className={active ? undefined : "max-sm:sr-only"}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
