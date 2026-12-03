import { Activity, AlertTriangle, CalendarClock, LayoutGrid, Lightbulb } from "lucide-react";

import { Block, Lines } from "@/components/ui/skeleton";
import { getI18n } from "@/i18n/server";

import { Panel } from "./_dashboard/panel";

/**
 * Shown at once while the dashboard's data loads (Next.js wraps the page in
 * Suspense with this as the fallback). Same layout and panel titles as the
 * real page, with grey placeholder lines, so nothing jumps when it arrives.
 * It lives in the (home) group so it never shows for boards, Inbox or Settings.
 */
export default async function DashboardLoading() {
  const { t } = await getI18n();
  // A function, not one element: Recent activity has two layout spots, each needs its own copy (see page.tsx).
  const recent = (className?: string) => (
    <Panel title={t.dashboard.recent} icon={Activity} className={className}>
      <Lines widths={["w-2/3", "w-full", "w-5/6", "w-4/5"]} />
    </Panel>
  );

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-4 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="h-5" />
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight md:text-4xl">{t.dashboard.title}</h1>
          <p className="text-muted-foreground">{t.dashboard.subtitle}</p>
        </div>
        <Block className="h-10 w-44 rounded-full" />
      </div>
      {/* Screen readers hear this once instead of a page of grey boxes. */}
      <p role="status" className="sr-only">
        {t.dashboard.loading}
      </p>

      <div aria-hidden="true" className="grid grid-cols-1 gap-6 lg:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6 lg:order-2">
          <Panel title={t.dashboard.quickCapture} icon={Lightbulb} tone="ink">
            <Block className="h-12 rounded-full bg-ink-foreground/10" />
          </Panel>
          <div className="hidden lg:flex lg:flex-1 lg:flex-col">{recent("flex-1")}</div>
        </div>
        <div className="flex flex-col gap-6 lg:order-1 lg:col-span-2 xl:col-span-1">
          <Panel title={t.dashboard.deadlines} icon={CalendarClock}>
            <Lines widths={["w-1/4", "w-full", "w-full"]} />
          </Panel>
          <Panel title={t.dashboard.boards} icon={LayoutGrid} className="lg:order-2 lg:flex-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <Block className="h-24" />
              <Block className="h-24" />
              <Block className="h-24" />
            </div>
          </Panel>
          <Panel title={t.dashboard.blocked} icon={AlertTriangle} className="lg:order-1">
            <Lines widths={["w-3/4", "w-full", "w-1/3"]} />
          </Panel>
          <div className="flex flex-col lg:hidden">{recent()}</div>
        </div>
      </div>
    </main>
  );
}
