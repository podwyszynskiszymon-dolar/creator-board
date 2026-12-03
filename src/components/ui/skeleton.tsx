import { cn } from "@/lib/utils";

/**
 * Grey placeholders for loading.tsx screens: shown at once while a page's data
 * loads, in the same layout as the real page, so nothing jumps when it arrives.
 */

/** One placeholder block; it pulses unless the viewer asked for reduced motion. */
export function Block({ className }: { className: string }) {
  return <div className={cn("rounded-xl bg-foreground/6 motion-safe:animate-pulse", className)} />;
}

/** A few text-like placeholder lines (Tailwind width classes; inline styles are blocked by the CSP). */
export function Lines({ widths }: { widths: string[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      {widths.map((width, index) => (
        <Block key={index} className={cn("h-4", width)} />
      ))}
    </div>
  );
}

/**
 * A whole page placeholder: a title line and a few rows. Used by the simpler
 * pages (Inbox, Activity, Archive, Settings). `label` is read by screen readers
 * once, instead of a page of grey boxes.
 */
export function PageSkeleton({ label, rows = 5 }: { label: string; rows?: number }) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 md:p-8">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden="true" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Block className="h-9 w-48" />
          <Block className="h-4 w-72 max-w-full" />
        </div>
        <Block className="h-10 w-80 max-w-full rounded-full" />
        <div className="flex flex-col gap-3">
          {Array.from({ length: rows }, (_, index) => (
            <Block key={index} className="h-16 rounded-2xl" />
          ))}
        </div>
      </div>
    </main>
  );
}
