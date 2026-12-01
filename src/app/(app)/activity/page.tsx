import { History } from "lucide-react";
import Link from "next/link";

import { ACTOR_FILTERS, parseActorFilter, type ActorFilter } from "@/lib/activity";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listActivity } from "@/server/services/activity";

import { ActivityList } from "./activity-list";

export const metadata = { title: "Activity · Creator Board" };

const FILTER_LABEL: Record<ActorFilter, string> = { all: "All", user: "You", claude: "Claude" };

/** ?before= is the paging cursor: a positive whole number, anything else means "newest". */
function parseCursor(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{1,15}$/.test(value)) return null;
  const number = Number(value);
  return number > 0 ? number : null;
}

function activityHref(who: ActorFilter, before: number | null): string {
  const params = new URLSearchParams();
  if (who !== "all") params.set("who", who);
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
  const before = parseCursor(query.before);

  const db = await createSupabaseServerClient();
  const result = await listActivity(db, { beforeId: before, actor: who });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <History className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight">Activity</h1>
          <p className="text-xs text-muted-foreground">Every change from the last 30 days, by you or by Claude.</p>
        </div>
        <nav aria-label="Show changes by" className="flex shrink-0 rounded-lg bg-muted p-0.5">
          {ACTOR_FILTERS.map((filter) => (
            <Link
              key={filter}
              href={activityHref(filter, null)}
              aria-current={filter === who ? "page" : undefined}
              className={cn(
                "flex h-10 items-center rounded-md px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring md:h-8",
                filter === who ? "bg-background font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {FILTER_LABEL[filter]}
            </Link>
          ))}
        </nav>
      </header>

      {!result.ok ? (
        <p className="text-sm text-destructive">The activity could not be loaded. Try again.</p>
      ) : result.data.entries.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-12 text-center text-muted-foreground">
          <History className="size-6 opacity-60" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">
            {before !== null ? "No older changes." : who === "claude" ? "Claude has not changed anything yet." : "No changes yet."}
          </p>
          {before !== null && (
            <Link href={activityHref(who, null)} className="text-sm underline underline-offset-4 hover:text-foreground">
              Back to the latest changes
            </Link>
          )}
        </div>
      ) : (
        <>
          <ActivityList entries={result.data.entries} />
          <nav aria-label="More changes" className="flex flex-wrap items-center justify-between gap-2">
            {before !== null ? (
              <Link href={activityHref(who, null)} className={PAGER}>
                Back to latest
              </Link>
            ) : (
              <span />
            )}
            {result.data.nextBeforeId !== null && (
              <Link href={activityHref(who, result.data.nextBeforeId)} className={PAGER}>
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
  "flex h-10 items-center rounded-lg border border-input bg-background px-3 text-sm font-medium hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring md:h-9";
