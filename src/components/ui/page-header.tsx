import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The header every page shares: a large title, a crimson petal with the
 * page's icon, a short subtitle and optional actions on the right (they wrap
 * under on phones). Boards have their own coloured header (board-header.tsx).
 */
export function PageHeader({
  icon: Icon,
  title,
  subtitle,
  actions,
  className,
}: {
  icon?: LucideIcon;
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
        <div className="flex items-center gap-3">
          {Icon && (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground md:size-12">
              <Icon className="size-5 md:size-6" aria-hidden="true" />
            </span>
          )}
          <h1 className="truncate text-2xl leading-tight font-bold tracking-[-0.035em] md:text-4xl">{title}</h1>
        </div>
        {subtitle && <p className="mt-2 max-w-prose text-sm text-muted-foreground md:text-base">{subtitle}</p>}
      </div>
      {actions && <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
    </header>
  );
}
