import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The header every page shares: an icon in a soft tile, the title and a short
 * subtitle, plus optional actions on the right (they wrap under on phones).
 * `tile` lets a board use its own colour; the default is a tint of the accent.
 */
export function PageHeader({
  icon: Icon,
  iconNode,
  title,
  subtitle,
  tile,
  actions,
  className,
}: {
  /** A lucide icon, or (for boards) `iconNode`: an already-drawn icon. */
  icon?: LucideIcon;
  iconNode?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  tile?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-center gap-x-4 gap-y-3", className)}>
      <span
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-2xl",
          tile ?? "bg-primary/10 text-primary",
        )}
      >
        {Icon ? <Icon className="size-6" aria-hidden="true" /> : iconNode}
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
    </header>
  );
}

