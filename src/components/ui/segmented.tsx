import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * A pill-shaped choice of a few links (for example All / You / Claude). The
 * chosen one is filled with the accent colour; the choice lives in the URL.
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
    <nav aria-label={label} className={cn("flex shrink-0 rounded-full border bg-card p-1", className)}>
      {options.map((option) => (
        <Link
          key={option.href}
          href={option.href}
          aria-current={option.active ? "page" : undefined}
          className={cn(
            "flex h-9 items-center rounded-full px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring md:h-8",
            option.active
              ? "bg-primary font-medium text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
