import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** The frame every dashboard panel shares: title row (icon, title, optional link) and content. */
export function Panel({
  title,
  icon: Icon,
  link,
  className,
  children,
}: {
  title: string;
  icon: LucideIcon;
  link?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}) {
  // Unique per render: a panel can appear twice on the page (side column and phone layout).
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn("flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm md:p-5", className)}
    >
      <header className="flex items-center gap-2">
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 id={id} className="flex-1 text-sm font-semibold">
          {title}
        </h2>
        {link && (
          <Link
            href={link.href}
            className="-mr-2 flex h-10 items-center gap-0.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring md:h-8"
          >
            {link.label}
            <ChevronRight className="size-3.5" aria-hidden="true" />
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
    <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>
  );
}
