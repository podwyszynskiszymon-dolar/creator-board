import { AlertTriangle, Bot, CalendarClock, Inbox, LayoutGrid } from "lucide-react";

import { cn } from "@/lib/utils";

import { Panel } from "./_dashboard/panel";

/**
 * Shown at once while the dashboard's data loads (Next.js wraps the page in
 * Suspense with this as the fallback). Same layout and panel titles as the
 * real page, with grey placeholder lines, so nothing jumps when it arrives.
 * It lives in the (home) group so it never shows for boards, Inbox or Settings.
 */
export default function DashboardLoading() {
  // A function, not one element: Claude's panel has two layout spots, each needs its own copy (see page.tsx).
  const claude = (className?: string) => (
    <Panel title="Claude" icon={Bot} className={className}>
      <Lines widths={["w-2/3", "w-full", "w-5/6", "w-4/5"]} />
    </Panel>
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">What needs you today, across all your boards.</p>
      </div>
      {/* Screen readers hear this once instead of a page of grey boxes. */}
      <p role="status" className="sr-only">
        Loading the dashboard…
      </p>

      <div aria-hidden="true" className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:order-2">
          <Panel title="Capture an idea" icon={Inbox}>
            <Block className="h-10" />
          </Panel>
          <div className="hidden lg:flex lg:flex-1 lg:flex-col">{claude("flex-1")}</div>
        </div>
        <div className="flex flex-col gap-6 lg:order-1 lg:col-span-2">
          <Panel title="Deadlines" icon={CalendarClock}>
            <Lines widths={["w-1/4", "w-full", "w-full"]} />
          </Panel>
          <Panel title="Boards" icon={LayoutGrid} className="lg:order-2 lg:flex-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <Block className="h-24" />
              <Block className="h-24" />
              <Block className="h-24" />
            </div>
          </Panel>
          <Panel title="Blocked" icon={AlertTriangle} className="lg:order-1">
            <Lines widths={["w-3/4", "w-full", "w-1/3"]} />
          </Panel>
          <div className="flex flex-col lg:hidden">{claude()}</div>
        </div>
      </div>
    </main>
  );
}

/** One grey placeholder; it pulses unless the viewer asked for reduced motion. */
function Block({ className }: { className: string }) {
  return <div className={cn("rounded-lg bg-muted motion-safe:animate-pulse", className)} />;
}

/** A few text-like placeholder lines (Tailwind width classes; inline styles are blocked by the CSP). */
function Lines({ widths }: { widths: string[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      {widths.map((width, index) => (
        <Block key={index} className={cn("h-4", width)} />
      ))}
    </div>
  );
}
