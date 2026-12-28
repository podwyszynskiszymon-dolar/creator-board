import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The header every page shares: a plain line icon (no coloured tile behind
 * it), a large bold title and a short subtitle, plus optional actions on the
 * right (they wrap under on phones). Boards pass `iconNode`, their own icon
 * already drawn in the board's colour.
 */
export function PageHeader({
  icon: Icon,
  iconNode,
  title,
  subtitle,
  actions,
  className,
}: {
  /** A lucide icon, or (for boards) `iconNode`: an already-drawn icon. */
  icon?: LucideIcon;
  iconNode?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end gap-x-4 gap-y-3", className)}>
      {/* basis-64: the title keeps at least ~16rem; when the actions do not fit beside it they
          wrap underneath, instead of squeezing the title to a few letters. */}
      <div className="min-w-0 flex-1 basis-64">
        <div className="flex items-center gap-2.5">
          {Icon ? (
            <Icon className="size-6 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            iconNode
          )}
          <h1 className="truncate text-[1.75rem] leading-tight font-bold tracking-tight md:text-4xl">{title}</h1>
        </div>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
    </header>
  );
}
