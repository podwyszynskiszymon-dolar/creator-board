"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useToast } from "@/components/toast";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import { archiveBoardAction, deleteBoardPermanentlyAction, moveBoardAction } from "../../actions";

/** Move the board in the sidebar, and archive it (with a confirmation step). */
export function BoardActions({ boardId, isFirst, isLast }: { boardId: string; isFirst: boolean; isLast: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const toast = useToast();
  const router = useRouter();

  function run(task: () => Promise<{ error: string | null }>) {
    setError(null);
    startTransition(async () => {
      const result = await task();
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Position in the sidebar</h2>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={pending || isFirst}
            onClick={() => run(() => moveBoardAction(boardId, "up"))}
          >
            <ArrowUp aria-hidden="true" /> Move up
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending || isLast}
            onClick={() => run(() => moveBoardAction(boardId, "down"))}
          >
            <ArrowDown aria-hidden="true" /> Move down
          </Button>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Archive</h2>
        <p className="text-sm text-muted-foreground">
          Hides the board and its cards. Nothing is deleted; you can restore it from the Archive later.
        </p>
        {confirming ? (
          <div className="flex gap-2">
            <Button
              variant="destructive"
              size="sm"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const result = await archiveBoardAction(boardId);
                  if (!result.error) {
                    toast({ message: "Board archived.", tone: "default", undoTx: result.undoTx });
                    router.push("/");
                  }
                  return result;
                })
              }
            >
              Yes, archive this board
            </Button>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" className="self-start" onClick={() => setConfirming(true)}>
            Archive board…
          </Button>
        )}
      </section>

      <section className="flex flex-col gap-2 rounded-lg border border-destructive/40 p-3">
        <h2 className="text-sm font-medium text-destructive">Delete permanently</h2>
        <p className="text-sm text-muted-foreground">
          Deletes the board with all its columns, tags and cards, and their history. This cannot be undone.
        </p>
        {confirmingDelete ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              size="sm"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const result = await deleteBoardPermanentlyAction(boardId);
                  if (!result.error) {
                    toast({ message: "Board deleted permanently.", tone: "default" });
                    router.push("/");
                  }
                  return result;
                })
              }
            >
              Yes, delete forever
            </Button>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirmingDelete(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="destructive" size="sm" className="self-start" onClick={() => setConfirmingDelete(true)}>
            Delete board permanently…
          </Button>
        )}
      </section>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
