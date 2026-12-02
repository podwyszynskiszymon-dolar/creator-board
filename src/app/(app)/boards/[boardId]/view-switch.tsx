"use client";

import { CalendarRange, Columns3, List, Table2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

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
      <div className="flex min-w-max gap-1 border-b">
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
                "-mb-px flex h-11 items-center gap-2 border-b-2 border-transparent px-3 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                active && "border-primary font-medium text-primary",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
