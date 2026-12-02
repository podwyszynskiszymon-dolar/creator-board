import type { LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * One block on a Settings page: a title, a one-line description and the
 * content. "danger" tints it red (for deleting the account).
 */
export function SettingsCard({
  title,
  description,
  icon: Icon,
  tone = "default",
  action,
  className,
  children,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  tone?: "default" | "danger";
  /** Something small on the right of the title (for example a badge). */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const danger = tone === "danger";
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex flex-col gap-5 rounded-2xl border p-5 shadow-panel md:p-6",
        danger ? "border-destructive/30 bg-destructive/5" : "bg-card",
        className,
      )}
    >
      <header className="flex items-start gap-3">
        {Icon && (
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl",
              danger ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary",
            )}
          >
            <Icon className="size-5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 id={id} className={cn("text-lg font-semibold", danger && "text-destructive")}>
            {title}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
