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
        danger ? "border-destructive/30 bg-destructive/5" : "border-transparent bg-card dark:border-border",
        className,
      )}
    >
      <header className="flex items-start gap-3">
        {Icon && (
          <Icon
            className={cn("mt-0.5 size-5 shrink-0", danger ? "text-destructive" : "text-muted-foreground")}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        )}
        <div className="min-w-0 flex-1">
          <h2 id={id} className={cn("text-lg font-bold tracking-[-0.025em]", danger && "text-destructive")}>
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
