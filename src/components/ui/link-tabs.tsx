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
 * Pill tabs made of links (the chosen one is an ink pill), so the chosen tab lives in the URL and works
 * with Back, reload and a shared link. Scrolls sideways on narrow phones.
 */
export function LinkTabs({ label, tabs, className }: { label: string; tabs: LinkTab[]; className?: string }) {
  return (
    <nav aria-label={label} className={cn("-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0", className)}>
      <ul className="flex min-w-max gap-1">
        {tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "relative isolate flex h-10 items-center gap-2 rounded-full px-4 text-sm text-muted-foreground transition-colors duration-150 hover:bg-card hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                tab.active && "font-medium text-ink-foreground hover:bg-transparent hover:text-ink-foreground",
              )}
            >
              {tab.active && <ActivePill name="tab-pill" />}
              {tab.icon && <tab.icon className="size-4" aria-hidden="true" />}
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    tab.active ? "bg-ink-foreground/15 text-ink-foreground" : "bg-muted text-muted-foreground",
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
