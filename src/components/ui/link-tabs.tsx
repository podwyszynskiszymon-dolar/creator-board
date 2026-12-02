import type { LucideIcon } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export type LinkTab = {
  href: string;
  label: string;
  icon?: LucideIcon;
  /** Optional number shown in a small pill (for example a count of items). */
  count?: number;
  active: boolean;
};

/**
 * Underline tabs made of links, so the chosen tab lives in the URL and works
 * with Back, reload and a shared link. Scrolls sideways on narrow phones.
 */
export function LinkTabs({ label, tabs, className }: { label: string; tabs: LinkTab[]; className?: string }) {
  return (
    <nav aria-label={label} className={cn("-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0", className)}>
      <ul className="flex min-w-max gap-1 border-b">
        {tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "-mb-px flex h-11 items-center gap-2 border-b-2 border-transparent px-3 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                tab.active && "border-primary font-medium text-primary",
              )}
            >
              {tab.icon && <tab.icon className="size-4" aria-hidden="true" />}
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={cn(
                    "rounded-md px-1.5 text-xs tabular-nums",
                    tab.active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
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
