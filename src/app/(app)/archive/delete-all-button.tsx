"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Trash2, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

import { deleteAllArchivedAction } from "./actions";

/**
 * "Delete all" for the Archive. Opens a dialog that names exactly what goes
 * ("3 boards and 12 cards"), with Cancel focused first (the safe choice) and a
 * red button to confirm. The counts are only what the person owns: the same
 * items the database function deletes.
 */
export function DeleteAllButton({ boards, cards }: { boards: number; cards: number }) {
  const { t } = useI18n();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const cancelRef = useRef<HTMLButtonElement>(null);

  const describe = (counts: { boards: number; cards: number }) =>
    [counts.boards > 0 && t.plural.boards(counts.boards), counts.cards > 0 && t.plural.cards(counts.cards)]
      .filter((part): part is string => Boolean(part))
      .join(` ${t.archive.and} `);

  function confirm() {
    startTransition(async () => {
      const result = await deleteAllArchivedAction();
      if (result.error) {
        toast({ message: result.error, tone: "error" });
        return;
      }
      setOpen(false);
      toast({ message: t.archive.deleteAllDone(describe(result.deleted ?? { boards, cards })), tone: "default" });
    });
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => pending || setOpen(next)}>
      <Dialog.Trigger
        render={
          <Button
            variant="ghost"
            className="h-10 shrink-0 bg-destructive/10 px-4 text-destructive hover:bg-destructive/20 hover:text-destructive"
          />
        }
      >
        <Trash2 aria-hidden="true" />
        {/* Tablets (sidebar + narrow content): icon only; the text stays for screen readers. */}
        <span className="md:max-lg:sr-only">{t.archive.deleteAll}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/30 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          initialFocus={cancelRef}
          className="fixed top-1/2 left-1/2 z-50 flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl border bg-background p-5 shadow-2xl outline-none transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none md:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold">{t.archive.deleteAllTitle}</Dialog.Title>
            <Dialog.Close
              aria-label={t.common.close}
              className="-m-2 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <X className="size-4" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-sm">
            {t.archive.deleteAllWhat(describe({ boards, cards }))}
          </Dialog.Description>
          <p className="text-sm text-muted-foreground">{t.archive.deleteAllOwnOnly}</p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Dialog.Close render={<Button ref={cancelRef} variant="ghost" className="h-10" disabled={pending} />}>
              {t.common.cancel}
            </Dialog.Close>
            <Button variant="destructive" className="h-10" disabled={pending} onClick={confirm}>
              <Trash2 aria-hidden="true" /> {t.archive.deleteAllConfirm}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
