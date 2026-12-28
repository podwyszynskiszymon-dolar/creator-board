import { Lightbulb } from "lucide-react";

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
import { Panel } from "./_dashboard/panel";
import { RecentActivityPanel } from "./_dashboard/recent-activity-panel";
import { CaptureButton, TodayLine } from "./_dashboard/today-heading";
import { QuickCapture } from "../inbox/quick-capture";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.dashboard} Â· kanbanOS` };
}

/** At most this many due cards are loaded; the panel shows the most urgent ones. */
const DUE_LIMIT = 50;
/** How many of the latest changes (anyone's) the dashboard lists. */
const RECENT = 3;
/** The quick-capture box, so the header button can jump to it. */
const CAPTURE_INPUT = "quick-capture";
/** How many blocked cards the Overview's list shows (the rest are a count). */
const BLOCKED_SHOWN = 5;
/** "Next up" candidates; the panel keeps the first 5 that are not due soon for the viewer. */
const NEXT_FETCH = 10;

/**
 * The dashboard: the page after login. Everything comes from the same services
 * as the rest of the app (row-level security applies). Layout: on wide screens a
 * main column (Deadlines, Blocked, Boards) and a side column (capture, recent
 * activity), both ending on the same line; on phones one column, most urgent first.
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
  // Recent activity is a function, not one shared element: each of its two spots below needs its
  // own copy, so each gets its own heading id (React renders one shared element only once).
  const recent = (className?: string) =>
    week.ok && latest.ok ? (
      <RecentActivityPanel
        latest={latest.data.entries}
        claudeWeek={week.data.claude}
        connectorUrl={MCP_SERVER_URL.href}
        className={className}
      />
    ) : null;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-4 md:p-8">
      {password === "changed" && (
        <Alert role="status" className="max-w-md">
          <AlertDescription>{t.dashboard.passwordSaved}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TodayLine />
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight md:text-4xl">{t.dashboard.title}</h1>
          <p className="text-muted-foreground">{t.dashboard.subtitle}</p>
        </div>
        <CaptureButton targetId={CAPTURE_INPUT} />
      </div>

      {invitations.ok && invitations.data.length > 0 && <InvitationsPanel invitations={invitations.data} />}

      {!overview.ok || !due.ok ? (
        <Alert variant="destructive">
          <AlertDescription>{t.dashboard.loadFailed}</AlertDescription>
        </Alert>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Columns stretch to the same height; the last panel of each fills the rest (xl:flex-1). */}
          {/* Side column first in the code, so on phones capture comes first; on wide screens it moves right.
              Two columns only from xl: next to the sidebar, a 1024 px screen leaves too little room for both. */}
          <div className="flex flex-col gap-6 xl:order-2">
            <Panel
              title={t.dashboard.quickCapture}
              icon={Lightbulb}
              tone="ink"
              link={{ href: "/inbox", label: t.dashboard.inboxLink(overview.data.inboxCount) }}
            >
              <QuickCapture placeholder={t.dashboard.newIdea} inputId={CAPTURE_INPUT} compact onInk />
            </Panel>
            {/* Wide screens: recent activity in the side column. */}
            <div className="hidden xl:flex xl:flex-1 xl:flex-col">{recent("flex-1")}</div>
          </div>
          <div className="flex flex-col gap-6 xl:order-1">
            {/* Deadlines, then the Overview charts, then Boards (which fills the rest on wide screens). */}
            <DeadlinesPanel cards={due.data} next={next.ok ? next.data : []} />
            <OverviewPanel
              {...doneVsOpen(overview.data.boards)}
              dueDates={dueDates.ok ? dueDates.data : []}
              blocked={blocked.ok ? blocked.data : null}
            />
            <BoardsPanel boards={overview.data.boards} className="xl:flex-1" />
            <div className="flex flex-col xl:hidden">{recent()}</div>
          </div>
        </div>
      )}
    </main>
  );
}
