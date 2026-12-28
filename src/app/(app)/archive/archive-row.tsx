"use client";

import { Menu } from "@base-ui/react/menu";
import { EllipsisVertical, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { POPUP } from "@/components/ui/menu-styles";
import { cn } from "@/lib/utils";

import { deleteBoardPermanentlyAction, restoreBoardAction } from "../boards/actions";
import { deleteCardPermanentlyAction, restoreCardAction } from "../cards/actions";

/** Restore and delete, per kind of item. */
const ACTIONS = {
  board: { restore: restoreBoardAction, remove: deleteBoardPermanentlyAction },
  card: { restore: restoreCardAction, remove: deleteCardPermanentlyAction },
} as const;

/**
 * One archived board or card: Restore (undoable, shows a toast with Undo) and
 * Delete permanently, which needs a second click because it cannot be undone.
 * After either, the server refreshes the page and the row disappears.
 */
export function ArchiveRow({
  kind,
  id,
  name,
  openHref,
  openLabel,
  children,
}: {
  kind: keyof typeof ACTIONS;
  id: string;
  /** Used in button labels, so screen readers hear which item a button is for. */
  name: string;
  /** Optional "…" menu entry that opens where the item lived (for example its board). */
  openHref?: string;
  openLabel?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const toast = useToast();
  // The clicked button is replaced, so move keyboard focus to its stand-in:
  // Cancel when the question appears (the safe choice), Delete… when it goes away.
  const cancelRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const toggledByUser = useRef(false);
  useEffect(() => {
    if (!toggledByUser.current) return; // not on first render
    (confirming ? cancelRef : deleteRef).current?.focus();
  }, [confirming]);

  function setConfirmingAndFocus(value: boolean) {
    toggledByUser.current = true;
    setConfirming(value);
  }
  const { restore, remove } = ACTIONS[kind];
  const restoredText = kind === "board" ? t.archive.boardRestored : t.archive.cardRestored;
  const deletedText = kind === "board" ? t.archive.boardDeleted : t.archive.cardDeleted;

  function run(task: () => Promise<{ error: string | null; undoTx?: string | null }>, done: string) {
    startTransition(async () => {
      const result = await task();
      if (result.error) toast({ message: result.error, tone: "error" });
      else toast({ message: done, tone: "default", undoTx: result.undoTx });
    });
  }

  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center md:max-lg:flex-col md:max-lg:items-stretch md:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-xs text-muted-foreground">{t.archive.deleteForever}</span>
            <Button
              variant="destructive"
              size="sm"
              disabled={pending}
              aria-label={t.archive.yesDeleteLabel(name)}
              onClick={() => run(() => remove(id), deletedText)}
              className="h-10 rounded-lg"
            >
              {t.archive.yesDelete}
            </Button>
            <Button
              ref={cancelRef}
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => setConfirmingAndFocus(false)}
              className="h-10 rounded-lg"
            >
              {t.common.cancel}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              aria-label={t.archive.restoreLabel(name)}
              onClick={() => run(() => restore(id), restoredText)}
              className="h-10 rounded-lg px-3"
            >
              <RotateCcw aria-hidden="true" /> {t.archive.restore}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              ref={deleteRef}
              aria-label={t.archive.deleteLabel(name)}
              onClick={() => setConfirmingAndFocus(true)}
              className="h-10 rounded-lg bg-destructive/10 px-3 text-destructive hover:bg-destructive/20 hover:text-destructive"
            >
              <Trash2 aria-hidden="true" /> {t.common.delete}
            </Button>
            {openHref && (
              <Menu.Root>
                <Menu.Trigger
                  aria-label={t.archive.moreOptions(name)}
                  className="flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <EllipsisVertical className="size-4" aria-hidden="true" />
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner sideOffset={4} align="end" className="z-50 outline-none">
                    <Menu.Popup className={cn(POPUP, "min-w-40")}>
                      <Menu.Item
                        className="flex min-h-10 items-center rounded-xl px-2 text-sm outline-none data-highlighted:bg-muted"
                        onClick={() => router.push(openHref)}
                      >
                        {openLabel ?? t.archive.open}
                      </Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            )}
          </>
        )}
      </div>
    </li>
  );
}
