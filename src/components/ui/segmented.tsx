import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * A pill-shaped choice of a few links (for example All / You / Claude). The
 * chosen one is a white chip with crimson text; the choice lives in the URL. On a narrow screen it
 * scrolls sideways instead of pushing the page wider.
 */
export function Segmented({
  label,
  options,
  className,
}: {
  label: string;
  options: { href: string; label: string; active: boolean }[];
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn(
        "flex max-w-full min-w-0 overflow-x-auto rounded-item bg-muted p-1 [scrollbar-width:none]",
        className,
      )}>
      {options.map((option) => (
        <Link
          key={option.href}
          href={option.href}
          aria-current={option.active ? "page" : undefined}
          className={cn(
            "flex h-10 shrink-0 items-center rounded-item px-3 text-sm whitespace-nowrap transition-colors sm:px-4 focus-visible:outline-2 focus-visible:outline-ring md:h-8",
            option.active
              ? "bg-card font-semibold text-brand-text"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
