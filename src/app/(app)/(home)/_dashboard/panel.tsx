import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** The id of the Deadlines panel, so a click on a "Due this week" bar can bring it into view. */
export const DEADLINES_ID = "deadlines";

/**
 * The frame every dashboard panel shares: title row (title, optional link) and content.
 * tone "plain" has no box (the board tiles are boxes themselves).
 */
export function Panel({
  title,
  link,
  tone = "default",
  id: sectionId,
  className,
  children,
}: {
  /** Optional anchor, so other parts of the page can scroll to this panel. */
  id?: string;
  title: string;
  link?: { href: string; label: string };
  tone?: "default" | "plain";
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
        "@container flex min-w-0 flex-col gap-3",
        tone === "default" && "rounded-2xl bg-card p-4 shadow-panel md:p-6",
        className,
      )}
    >
      <header className="flex items-center gap-3">
        <h2 id={id} className="min-w-0 flex-1 text-lg font-bold tracking-[-0.025em]">
          {title}
        </h2>
        {link && (
          <Link
            href={link.href}
            className="-mr-2 flex h-10 shrink-0 items-center gap-1 rounded-item px-2 text-sm font-medium whitespace-nowrap text-brand-text transition-colors hover:bg-brand-soft md:h-7 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {link.label}
            <ArrowRight className="size-3.5" aria-hidden="true" />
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
