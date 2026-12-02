import { ToastProvider } from "@/components/toast";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { shownName } from "@/lib/schemas/profile";
import { listBoards } from "@/server/services/boards";
import { getProfile } from "@/server/services/profile";

import { Sidebar } from "./sidebar";

/**
 * Wraps every page of the app (the "(app)" folder is a route group: it adds
 * no part to the URL). requireUser() runs before anything renders, so signed
 * out visitors never see these pages.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const db = await createSupabaseServerClient();

  const [boards, inbox, profile] = await Promise.all([
    listBoards(db, user.id),
    db.from("cards").select("id", { count: "exact", head: true }).is("board_id", null).is("archived_at", null),
    getProfile(db),
  ]);
  const displayName = profile.ok ? profile.data.displayName : null;

  return (
    <ToastProvider>
      <div className="flex min-h-svh flex-col bg-background md:flex-row">
        <Sidebar
          boards={(boards.ok ? boards.data : []).map((board) => ({ ...board, shared: board.ownerId !== user.id }))}
          inboxCount={inbox.count ?? 0}
          user={{
            name: shownName(displayName, user.email),
            email: user.email,
            avatarUrl: profile.ok ? profile.data.avatarUrl : null,
          }}
        />
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </ToastProvider>
  );
}
