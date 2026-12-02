import { Inbox } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { DEADLINE_FETCH_DAYS } from "@/lib/deadlines";
import { MCP_SERVER_URL } from "@/mcp/urls";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getActivityStats, listActivity } from "@/server/services/activity";
import { listBoardOverview } from "@/server/services/boards";
import { blockedCards, cardsDueBy } from "@/server/services/cards";

import { BlockedPanel } from "./_dashboard/blocked-panel";
import { BoardsPanel } from "./_dashboard/boards-panel";
import { ClaudePanel } from "./_dashboard/claude-panel";
import { DeadlinesPanel } from "./_dashboard/deadlines-panel";
import { Panel } from "./_dashboard/panel";
import { QuickCapture } from "../inbox/quick-capture";

export const metadata = { title: "Dashboard · Creator Board" };

/** At most this many due cards are loaded; the panel shows the most urgent ones. */
const DUE_LIMIT = 50;
/** How many of Claude's latest changes the dashboard lists. */
const CLAUDE_LATEST = 3;
/** How many blocked cards the dashboard lists (the rest are a count). */
const BLOCKED_SHOWN = 5;

/**
 * The dashboard: the page after login. Everything comes from the same services
 * as the rest of the app (row-level security applies). Layout: on wide screens a
 * main column (Deadlines, Blocked, Boards) and a side column (capture, Claude's
 * activity), both ending on the same line; on phones one column, most urgent first.
 */
export default async function Dashboard({ searchParams }: PageProps<"/">) {
  await requireUser();
  const { password } = await searchParams;
  const db = await createSupabaseServerClient();

  const [overview, due, week, latest, blocked] = await Promise.all([
    listBoardOverview(db),
    // A few days past the server's (UTC) date, so the viewer's own "today" never misses a card.
    cardsDueBy(db, DEADLINE_FETCH_DAYS, DUE_LIMIT),
    getActivityStats(db, 7),
    listActivity(db, { beforeId: null, actor: "claude", limit: CLAUDE_LATEST }),
    blockedCards(db, BLOCKED_SHOWN),
  ]);

  // Blocked and Claude are extras: if one's data fails, the rest of the dashboard still shows.
  // Claude is a function, not one shared element: each of its two spots below needs its own
  // copy, so each gets its own heading id (React renders one shared element only once).
  const claude = (className?: string) =>
    week.ok && latest.ok ? (
      <ClaudePanel
        week={week.data.claude}
        latest={latest.data.entries}
        connectorUrl={MCP_SERVER_URL.href}
        className={className}
      />
    ) : null;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-8">
      {password === "changed" && (
        <Alert role="status" className="max-w-md">
          <AlertDescription>Your new password is saved.</AlertDescription>
        </Alert>
      )}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">What needs you today, across all your boards.</p>
      </div>

      {!overview.ok || !due.ok ? (
        <Alert variant="destructive">
          <AlertDescription>The dashboard could not be loaded. Try again.</AlertDescription>
        </Alert>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Columns stretch to the same height; the last panel of each fills the rest (lg:flex-1). */}
          {/* Side column first in the code, so on phones capture comes first; on wide screens it moves right. */}
          <div className="flex flex-col gap-6 lg:order-2">
            <Panel
              title="Capture an idea"
              icon={Inbox}
              link={{ href: "/inbox", label: `Inbox (${overview.data.inboxCount})` }}
            >
              <QuickCapture placeholder="New idea…" />
            </Panel>
            {/* Wide screens: Claude in the side column. */}
            <div className="hidden lg:flex lg:flex-1 lg:flex-col">{claude("flex-1")}</div>
          </div>
          <div className="flex flex-col gap-6 lg:order-1 lg:col-span-2">
            {/* Phones: Deadlines, Boards, Blocked, Claude. Wide screens: Blocked moves up under
                Deadlines (lg:order), next to the other "needs you" panel. */}
            <DeadlinesPanel cards={due.data} />
            <BoardsPanel boards={overview.data.boards} className="lg:order-2 lg:flex-1" />
            {blocked.ok && (
              <BlockedPanel cards={blocked.data.cards} total={blocked.data.total} className="lg:order-1" />
            )}
            <div className="flex flex-col lg:hidden">{claude()}</div>
          </div>
        </div>
      )}
    </main>
  );
}
