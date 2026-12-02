import { CalendarDays, Clock } from "lucide-react";
import Link from "next/link";

import { LinkMenu } from "@/components/link-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import {
  ACTIVITY_RANGES,
  ACTOR_FILTERS,
  parseActivityRange,
  parseActorFilter,
  RANGE_LABEL,
  rangeStart,
  type ActivityRange,
  type ActorFilter,
} from "@/lib/activity";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listActivity } from "@/server/services/activity";

import { ActivityList } from "./activity-list";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.activity} · kanbanOS` };
}

const FILTER_LABEL: Record<ActorFilter, string> = { all: "All", user: "You", claude: "Claude" };

/** ?before= is the paging cursor: a positive whole number, anything else means "newest". */
function parseCursor(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{1,15}$/.test(value)) return null;
  const number = Number(value);
  return number > 0 ? number : null;
}

function activityHref(who: ActorFilter, range: ActivityRange, before: number | null): string {
  const params = new URLSearchParams();
  if (who !== "all") params.set("who", who);
  if (range !== "30d") params.set("range", range);
  if (before !== null) params.set("before", String(before));
  const query = params.toString();
  return query ? `/activity?${query}` : "/activity";
}

/**
 * Everything that changed in the last 30 days, newest first, by you or by
 * Claude, one entry per change, with Undo where it is still possible.
 */
export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  await requireUser();
  const query = await searchParams;
  const who = parseActorFilter(query.who);
  const range = parseActivityRange(query.range);
  const before = parseCursor(query.before);

  const db = await createSupabaseServerClient();
  const result = await listActivity(db, { beforeId: before, actor: who, since: rangeStart(range, new Date()) });
  const href = (options: { who?: ActorFilter; range?: ActivityRange; before?: number | null }) =>
    activityHref(options.who ?? who, options.range ?? range, options.before ?? null);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-8">
      <PageHeader
        icon={Clock}
        title="Activity"
        subtitle="Every change from the last 30 days, by you or by Claude."
        actions={
          <>
            <Segmented
              label="Show changes by"
              options={ACTOR_FILTERS.map((filter) => ({
                href: href({ who: filter }),
                label: FILTER_LABEL[filter],
                active: filter === who,
              }))}
            />
            <LinkMenu
              label="Time range"
              icon={<CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />}
              options={ACTIVITY_RANGES.map((option) => ({
                href: href({ range: option }),
                label: RANGE_LABEL[option],
                active: option === range,
              }))}
            />
          </>
        }
      />

      {!result.ok ? (
        <p className="text-sm text-destructive">The activity could not be loaded. Try again.</p>
      ) : result.data.entries.length === 0 ? (
        <EmptyState
          icon={Clock}
          title={
            before !== null
              ? "No older changes."
              : who === "claude"
                ? "Claude has not changed anything in this time."
                : "No changes in this time."
          }
        >
          {before !== null && (
            <Link href={href({})} className="text-sm underline underline-offset-4 hover:text-foreground">
              Back to the latest changes
            </Link>
          )}
        </EmptyState>
      ) : (
        <>
          <ActivityList entries={result.data.entries} />
          <nav aria-label="More changes" className="flex flex-wrap items-center justify-between gap-2">
            {before !== null ? (
              <Link href={href({})} className={PAGER}>
                Back to latest
              </Link>
            ) : (
              <span />
            )}
            {result.data.nextBeforeId !== null && (
              <Link href={href({ before: result.data.nextBeforeId })} className={PAGER}>
                Show older
              </Link>
            )}
          </nav>
        </>
      )}
    </main>
  );
}

const PAGER =
  "flex h-10 items-center rounded-xl border bg-card px-4 text-sm font-medium shadow-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
