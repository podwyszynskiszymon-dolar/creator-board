import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A calm dashed box for "nothing here yet", with an icon and an optional action. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 rounded-2xl border border-dashed border-input px-6 py-10 text-center text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-6 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
      <p className="text-sm font-medium text-foreground">{title}</p>
      {children}
    </div>
  );
}
