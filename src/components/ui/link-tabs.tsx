import type { LucideIcon } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { ActivePill } from "./active-pill";

export type LinkTab = {
  href: string;
  label: string;
  icon?: LucideIcon;
  /** Optional number shown in a small pill (for example a count of items). */
  count?: number;
  active: boolean;
};

/**
 * Tabs made of links (the chosen one is soft crimson, like in the menu), so the chosen tab lives in the URL and works
 * with Back, reload and a shared link. Scrolls sideways on narrow phones.
 * `side`: from 1280px the tabs stand in a column (the Settings menu).
 */
export function LinkTabs({
  label,
  tabs,
  side = false,
  className,
}: {
  label: string;
  tabs: LinkTab[];
  side?: boolean;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn("-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0", className)}>
      <ul className={cn("flex min-w-max gap-1", side && "xl:min-w-0 xl:flex-col")}>
        {tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "relative isolate flex h-10 items-center gap-2 rounded-item px-3 text-sm sm:px-4 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                tab.active && "font-semibold text-brand-text hover:bg-transparent hover:text-brand-text",
              )}
            >
              {tab.active && <ActivePill name="tab-pill" />}
              {tab.icon && <tab.icon className="size-4 max-sm:hidden" aria-hidden="true" />}
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={cn(
                    "rounded-mini px-1.5 text-xs tabular-nums",
                    tab.active ? "bg-card text-brand-text" : "bg-muted text-muted-foreground",
                  )}
                >
                  {tab.count}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
