import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/server/auth";

import { createBoardAction } from "../actions";
import { BoardForm } from "../board-form";

export const metadata = { title: "New board · Creator Board" };

export default async function NewBoardPage() {
  await requireUser();
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4 md:p-6">
      <Card>
        <CardHeader>
          <CardTitle>New board</CardTitle>
          <CardDescription>It starts with the columns Idea, To do, In progress, Review and Done.</CardDescription>
        </CardHeader>
        <CardContent>
          <BoardForm action={createBoardAction} submitLabel="Create board" />
        </CardContent>
      </Card>
    </main>
  );
}
