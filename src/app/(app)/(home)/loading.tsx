import { Petals } from "@/components/petals";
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
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-7 p-4 md:p-8">
      {/* A slim crimson band: the title with today's date, and one field to capture an idea. */}
      <header className="relative isolate flex flex-col gap-4 overflow-hidden rounded-2xl bg-primary p-5 text-primary-foreground md:px-7 md:py-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        <Petals wide />
        <div>
          <h1 className="text-3xl leading-tight font-bold tracking-[-0.04em] md:text-4xl">{t.dashboard.title}</h1>
          <p className="h-5" />
        </div>
        <Block className="h-11 w-full bg-white/15 lg:mb-8 lg:max-w-lg" />
      </header>
      {/* Screen readers hear this once instead of a page of grey boxes. */}
      <p role="status" className="sr-only">
        {t.dashboard.loading}
      </p>

      <div aria-hidden="true" className="flex flex-col gap-7">
        <Panel tone="plain" title={t.dashboard.boards}>
          <div className="grid gap-3 @lg:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-4">
            <Block className="h-28 rounded-2xl" />
            <Block className="h-28 rounded-2xl" />
            <Block className="h-28 rounded-2xl" />
          </div>
        </Panel>
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title={t.dashboard.deadlines}>
            <Lines widths={["w-1/4", "w-full", "w-full"]} />
          </Panel>
          <Panel title={t.dashboard.overview}>
            <Lines widths={["w-3/4", "w-full", "w-1/3"]} />
          </Panel>
        </div>
      </div>
    </main>
  );
}
