import { Plus } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/server/auth";

import { createBoardAction } from "../actions";
import { BoardForm } from "../board-form";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.newBoard} · kanbanOS` };
}

export default async function NewBoardPage() {
  await requireUser();
  const { t } = await getI18n();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-8">
      <PageHeader
        icon={Plus}
        title={t.titles.newBoard}
        subtitle={t.boardSettings.newBoardSubtitle}
      />
      <Card className="p-2 md:p-4">
        <CardContent>
          <BoardForm action={createBoardAction} submitLabel={t.boardSettings.createBoard} />
        </CardContent>
      </Card>
    </main>
  );
}
