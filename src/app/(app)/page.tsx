import { Inbox } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { DEADLINE_FETCH_DAYS } from "@/lib/deadlines";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listBoardOverview } from "@/server/services/boards";
import { cardsDueBy } from "@/server/services/cards";

import { BoardsPanel } from "./_dashboard/boards-panel";
import { DeadlinesPanel } from "./_dashboard/deadlines-panel";
import { Panel } from "./_dashboard/panel";
import { QuickCapture } from "./inbox/quick-capture";

export const metadata = { title: "Dashboard · Creator Board" };

/** At most this many due cards are loaded; the panel shows the most urgent ones. */
const DUE_LIMIT = 50;

/**
 * The dashboard: the page after login. Everything comes from the same services
 * as the rest of the app (row-level security applies). Layout: on wide screens a
 * main column (Deadlines, Boards) and a side column (capture, and later Claude's
 * activity and blocked cards); on phones one column, most urgent first.
 */
export default async function Dashboard({ searchParams }: PageProps<"/">) {
  await requireUser();
  const { password } = await searchParams;
  const db = await createSupabaseServerClient();

  // A few days past the server's (UTC) date, so the viewer's own "today" never misses a card.
  const [overview, due] = await Promise.all([listBoardOverview(db), cardsDueBy(db, DEADLINE_FETCH_DAYS, DUE_LIMIT)]);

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
        <div className="grid items-start gap-6 lg:grid-cols-3">
          {/* Side column first in the code, so on phones capture comes first; on wide screens it moves right. */}
          <div className="flex flex-col gap-6 lg:order-2">
            <Panel
              title="Capture an idea"
              icon={Inbox}
              link={{ href: "/inbox", label: `Inbox (${overview.data.inboxCount})` }}
            >
              <QuickCapture placeholder="New idea…" />
            </Panel>
          </div>
          <div className="flex flex-col gap-6 lg:order-1 lg:col-span-2">
            <DeadlinesPanel cards={due.data} />
            <BoardsPanel boards={overview.data.boards} />
          </div>
        </div>
      )}
    </main>
  );
}
