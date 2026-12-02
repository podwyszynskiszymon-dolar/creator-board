import { ToastProvider } from "@/components/toast";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listBoards } from "@/server/services/boards";

import { Sidebar } from "./sidebar";

/**
 * Wraps every page of the app (the "(app)" folder is a route group: it adds
 * no part to the URL). requireUser() runs before anything renders, so signed
 * out visitors never see these pages.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const db = await createSupabaseServerClient();

  const [boards, inbox] = await Promise.all([
    listBoards(db),
    db.from("cards").select("id", { count: "exact", head: true }).is("board_id", null).is("archived_at", null),
  ]);

  return (
    <ToastProvider>
      <div className="flex min-h-svh flex-col bg-background md:flex-row">
        <Sidebar
          boards={boards.ok ? boards.data : []}
          inboxCount={inbox.count ?? 0}
          // Until a profile name is set, the part of the email before "@" stands in for it.
          user={{ name: user.email?.split("@")[0] ?? "You", email: user.email, avatarUrl: null }}
        />
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </ToastProvider>
  );
}
