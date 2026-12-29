import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Petals } from "@/components/petals";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { doneVsOpen, DUE_WEEK_DAYS } from "@/lib/dashboard-charts";
import { DEADLINE_FETCH_DAYS } from "@/lib/deadlines";
import { MCP_SERVER_URL } from "@/mcp/urls";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getActivityStats, listActivity } from "@/server/services/activity";
import { listBoardOverview } from "@/server/services/boards";
import { blockedCards, cardsDueBy, dueDatesUntil, nextDueCards } from "@/server/services/cards";
import { myInvitations } from "@/server/services/invites";

import { BoardsPanel } from "./_dashboard/boards-panel";
import { DeadlinesPanel } from "./_dashboard/deadlines-panel";
import { InvitationsPanel } from "./_dashboard/invitations-panel";
import { OverviewPanel } from "./_dashboard/overview-panel";
import { RecentActivityPanel } from "./_dashboard/recent-activity-panel";
import { TodayLine } from "./_dashboard/today-heading";
import { QuickCapture } from "../inbox/quick-capture";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.dashboard} · kanbanOS` };
}

/** At most this many due cards are loaded; the panel shows the most urgent ones. */
const DUE_LIMIT = 50;
/** How many of the latest changes (anyone's) the dashboard lists. */
const RECENT = 3;
/** How many blocked cards the Overview's list shows (the rest are a count). */
const BLOCKED_SHOWN = 5;
/** "Next up" candidates; the panel keeps the first 5 that are not due soon for the viewer. */
const NEXT_FETCH = 10;

/**
 * The dashboard: the page after login. Everything comes from the same services
 * as the rest of the app (row-level security applies). From the top: capture an
 * idea, the boards as tinted tiles, then deadlines beside the overview and the
 * latest changes; on phones everything stands in one column.
 */
export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const { t } = await getI18n();
  const { password } = await searchParams;
  const db = await createSupabaseServerClient();

  const [overview, due, next, dueDates, week, latest, blocked, invitations] = await Promise.all([
    listBoardOverview(db),
    // A few days past the server's (UTC) date, so the viewer's own "today" never misses a card.
    cardsDueBy(db, DEADLINE_FETCH_DAYS, DUE_LIMIT),
    nextDueCards(db, 0, NEXT_FETCH),
    // One day more than the chart shows, so a viewer ahead of the server's (UTC) date is covered.
    dueDatesUntil(db, DUE_WEEK_DAYS),
    getActivityStats(db, 7),
    listActivity(db, { viewerId: user.id, beforeId: null, actor: "all", limit: RECENT }),
    blockedCards(db, BLOCKED_SHOWN),
    myInvitations(db),
  ]);

  // Next up, the charts' due dates, Blocked and Recent activity are extras: if one's data fails,
  // the rest of the dashboard still shows.

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-7 p-4 md:p-8">
      {password === "changed" && (
        <Alert role="status" className="max-w-md">
          <AlertDescription>{t.dashboard.passwordSaved}</AlertDescription>
        </Alert>
      )}
      {/* A slim crimson band: the title with today's date, and one field to capture an idea. */}
      <header className="relative isolate flex flex-col gap-4 overflow-hidden rounded-2xl bg-primary p-5 text-primary-foreground md:px-7 md:py-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        <Petals wide />
        <div>
          <h1 className="text-3xl leading-tight font-bold tracking-[-0.04em] md:text-4xl">{t.dashboard.title}</h1>
          <TodayLine />
        </div>
        <section aria-label={t.dashboard.quickCapture} className="flex w-full flex-col items-start gap-1 lg:max-w-lg">
          <div className="w-full">
            <QuickCapture placeholder={t.dashboard.newIdea} slim />
          </div>
          {overview.ok && (
            <Link
              href="/inbox"
              className="-ml-2 flex min-h-10 items-center gap-1 rounded-item px-2 text-xs font-medium text-white/85 hover:text-white focus-visible:outline-2 focus-visible:outline-white md:min-h-7"
            >
              {t.dashboard.inboxLink(overview.data.inboxCount)}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          )}
        </section>
      </header>

      {invitations.ok && invitations.data.length > 0 && <InvitationsPanel invitations={invitations.data} />}

      {!overview.ok || !due.ok ? (
        <Alert variant="destructive">
          <AlertDescription>{t.dashboard.loadFailed}</AlertDescription>
        </Alert>
      ) : (
        <>
          <BoardsPanel boards={overview.data.boards} />
          {/* Two columns only from 1280px: next to the navigation, narrower screens leave too little room. */}
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <DeadlinesPanel cards={due.data} next={next.ok ? next.data : []} />
            <div className="flex min-w-0 flex-col gap-4">
              <OverviewPanel
                {...doneVsOpen(overview.data.boards)}
                dueDates={dueDates.ok ? dueDates.data : []}
                blocked={blocked.ok ? blocked.data : null}
              />
              {week.ok && latest.ok && (
                <RecentActivityPanel
                  latest={latest.data.entries}
                  claudeWeek={week.data.claude}
                  connectorUrl={MCP_SERVER_URL.href}
                />
              )}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
