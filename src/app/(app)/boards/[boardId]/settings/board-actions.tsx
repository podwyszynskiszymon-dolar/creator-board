"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import { archiveBoardAction, deleteBoardPermanentlyAction, moveBoardAction } from "../../actions";

/** Move the board in the sidebar, and archive it (with a confirmation step). */
export function BoardActions({ boardId, isFirst, isLast }: { boardId: string; isFirst: boolean; isLast: boolean }) {
  const { t, msg } = useI18n();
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
        <h2 className="text-sm font-medium">{t.boardSettings.position}</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={pending || isFirst}
            onClick={() => run(() => moveBoardAction(boardId, "up"))}
          >
            <ArrowUp aria-hidden="true" /> {t.boardSettings.moveUp}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending || isLast}
            onClick={() => run(() => moveBoardAction(boardId, "down"))}
          >
            <ArrowDown aria-hidden="true" /> {t.boardSettings.moveDown}
          </Button>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">{t.boardSettings.archive}</h2>
        <p className="text-sm text-muted-foreground">
          {t.boardSettings.archiveText}
        </p>
        {confirming ? (
          <div className="flex flex-wrap gap-2">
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
              {t.boardSettings.yesArchive}
            </Button>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
              {t.common.cancel}
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" className="self-start" onClick={() => setConfirming(true)}>
            {t.boardSettings.archiveBoard}
          </Button>
        )}
      </section>

      <section className="flex flex-col gap-2 rounded-lg border border-destructive/40 p-3">
        <h2 className="text-sm font-medium text-destructive">{t.boardSettings.deletePermanently}</h2>
        <p className="text-sm text-muted-foreground">
          {t.boardSettings.deleteText}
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
              {t.boardSettings.yesDeleteForever}
            </Button>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirmingDelete(false)}>
              {t.common.cancel}
            </Button>
          </div>
        ) : (
          <Button variant="destructive" size="sm" className="self-start" onClick={() => setConfirmingDelete(true)}>
            {t.boardSettings.deleteBoard}
          </Button>
        )}
      </section>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{msg(error)}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
