import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** The id of the Deadlines panel, so a click on a "Due this week" bar can bring it into view. */
export const DEADLINES_ID = "deadlines";

/**
 * The frame every dashboard panel shares: title row (icon, title, optional link) and content.
 * tone "ink" is the dark hero card (one per page, for the thing you do most: capturing ideas).
 */
export function Panel({
  title,
  icon: Icon,
  link,
  tone = "default",
  id: sectionId,
  className,
  children,
}: {
  /** Optional anchor, so other parts of the page can scroll to this panel. */
  id?: string;
  title: string;
  icon: LucideIcon;
  link?: { href: string; label: string };
  tone?: "default" | "ink";
  className?: string;
  children: ReactNode;
}) {
  // Unique per render: a panel can appear twice on the page (side column and phone layout).
  const id = useId();
  return (
    <section
      id={sectionId}
      aria-labelledby={id}
      className={cn(
        "flex flex-col gap-4 rounded-2xl border border-transparent p-5 shadow-panel md:p-6",
        tone === "ink" ? "bg-ink text-ink-foreground shadow-lift" : "bg-card dark:border-border",
        className,
      )}
    >
      <header className="flex items-center gap-3">
        <Icon
          className={cn("size-5", tone === "ink" ? "text-caramel" : "text-muted-foreground")}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <h2 id={id} className="flex-1 text-lg font-semibold">
          {title}
        </h2>
        {link && (
          <Link
            href={link.href}
            className={cn(
              "-mr-2 flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              tone === "ink"
                ? "text-ink-foreground/70 hover:bg-ink-foreground/10 hover:text-ink-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {link.label}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

/** A quiet one-line message for a panel with nothing to show. */
export function PanelEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-input px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>
  );
}
