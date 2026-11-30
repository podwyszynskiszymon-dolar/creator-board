import { Settings2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BoardIcon } from "@/components/board-icon";
import { idSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getBoard } from "@/server/services/boards";

export default async function BoardPage({ params }: PageProps<"/boards/[boardId]">) {
  await requireUser();
  const { boardId } = await params;

  // A malformed id in the URL is simply "not found" (no database call needed).
  const id = idSchema.safeParse(boardId);
  if (!id.success) notFound();

  const db = await createSupabaseServerClient();
  const result = await getBoard(db, id.data);
  // Another user's board looks exactly like a missing one (row-level security).
  if (!result.ok || !result.data) notFound();
  const board = result.data;

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:p-6">
      <header className="flex items-center gap-2">
        <BoardIcon icon={board.icon} color={board.color} className="size-5" />
        <h1 className="text-xl font-semibold tracking-tight">{board.name}</h1>
        <Link
          href={`/boards/${board.id}/settings`}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Settings2 className="size-4" aria-hidden="true" />
          Board settings
        </Link>
      </header>

      <div className="flex flex-1 gap-4 overflow-x-auto pb-2">
        {board.columns.map((column) => (
          <section
            key={column.id}
            aria-label={column.name}
            className="flex w-72 shrink-0 flex-col gap-3 rounded-xl border bg-background/60 p-3"
          >
            <h2 className="flex items-center justify-between text-sm font-medium">
              {column.name}
              <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground tabular-nums">0</span>
            </h2>
            <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
              No cards yet
            </p>
          </section>
        ))}
      </div>
    </main>
  );
}
