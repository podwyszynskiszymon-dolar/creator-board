import { Settings2 } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { idSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getBoard, listBoards } from "@/server/services/boards";

import { updateBoardAction } from "../../actions";
import { BoardForm } from "../../board-form";

import { BoardActions } from "./board-actions";
import { ColumnsManager } from "./columns-manager";
import { TagsManager } from "./tags-manager";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.boardSettings} · kanbanOS` };
}

export default async function BoardSettingsPage({ params }: PageProps<"/boards/[boardId]/settings">) {
  const user = await requireUser();
  const { t } = await getI18n();
  const id = idSchema.safeParse((await params).boardId);
  if (!id.success) notFound();

  const db = await createSupabaseServerClient();
  const [board, all] = await Promise.all([getBoard(db, id.data), listBoards(db, user.id)]);
  if (!board.ok || !board.data) notFound();
  // Name, colour, icon, archiving: the owner's only (members edit columns and tags on the board itself).
  if (board.data.ownerId !== user.id) redirect(`/boards/${board.data.id}`);

  const order = all.ok ? all.data.map((b) => b.id) : [];
  const index = order.indexOf(board.data.id);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-8">
      <Link
        href={`/boards/${board.data.id}`}
        className="flex min-h-10 items-center self-start text-sm text-muted-foreground underline-offset-4 hover:underline md:min-h-0"
      >
        {t.boardSettings.backTo(board.data.name)}
      </Link>
      <PageHeader icon={Settings2} title={t.board.settings} subtitle={board.data.name} />
      <Card>
        <CardHeader>
          <CardTitle>{t.boardSettings.nameColourIcon}</CardTitle>
        </CardHeader>
        <CardContent>
          <BoardForm
            action={updateBoardAction}
            submitLabel={t.boardSettings.saveChanges}
            defaults={{ id: board.data.id, name: board.data.name, color: board.data.color, icon: board.data.icon, key: board.data.key }}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t.boardSettings.columns}</CardTitle>
        </CardHeader>
        <CardContent>
          <ColumnsManager boardId={board.data.id} columns={board.data.columns.map(({ id, name }) => ({ id, name }))} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t.boardSettings.tags}</CardTitle>
        </CardHeader>
        <CardContent>
          <TagsManager boardId={board.data.id} tags={board.data.tags} />
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <BoardActions boardId={board.data.id} isFirst={index <= 0} isLast={index === order.length - 1} />
        </CardContent>
      </Card>
    </main>
  );
}
