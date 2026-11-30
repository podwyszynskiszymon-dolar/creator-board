import Link from "next/link";

import { BoardIcon } from "@/components/board-icon";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listBoards } from "@/server/services/boards";

export default async function Home({ searchParams }: PageProps<"/">) {
  await requireUser();
  const { password, archived } = await searchParams;
  const db = await createSupabaseServerClient();
  const boards = await listBoards(db);

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      {password === "changed" && (
        <Alert role="status" className="max-w-md">
          <AlertDescription>Your new password is saved.</AlertDescription>
        </Alert>
      )}
      {archived === "board" && (
        <Alert role="status" className="max-w-md">
          <AlertDescription>The board was archived. Nothing was deleted.</AlertDescription>
        </Alert>
      )}
      <h1 className="text-xl font-semibold tracking-tight">Your boards</h1>
      {boards.ok ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {boards.data.map((board) => (
            <li key={board.id}>
              <Link
                href={`/boards/${board.id}`}
                className="flex items-center gap-3 rounded-xl border bg-background p-4 transition-colors hover:bg-muted"
              >
                <BoardIcon icon={board.icon} color={board.color} className="size-5" />
                <span className="font-medium">{board.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Alert variant="destructive">
          <AlertDescription>{boards.error}</AlertDescription>
        </Alert>
      )}
    </main>
  );
}
