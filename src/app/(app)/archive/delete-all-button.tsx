"use client";

import { Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { useToast } from "@/components/toast";
import * as AlertDialog from "@/components/ui/alert-dialog";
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
    <AlertDialog.Root open={open} onOpenChange={(next) => pending || setOpen(next)}>
      <AlertDialog.Trigger
        render={
          <Button
            variant="ghost"
            className="bg-destructive/10 text-destructive hover:bg-destructive/20"
          />
        }
      >
        <Trash2 aria-hidden="true" />
        {/* Tablets (sidebar + narrow content): icon only; the text stays for screen readers. */}
        <span className="md:max-lg:sr-only">{t.archive.deleteAll}</span>
      </AlertDialog.Trigger>
      <AlertDialog.Content initialFocus={cancelRef}>
        <AlertDialog.Title>{t.archive.deleteAllTitle}</AlertDialog.Title>
        <AlertDialog.Description className="mt-3 text-foreground">
          {t.archive.deleteAllWhat(describe({ boards, cards }))}
        </AlertDialog.Description>
        <p className="mt-3 text-sm text-muted-foreground">{t.archive.deleteAllOwnOnly}</p>
        <AlertDialog.Footer>
          <AlertDialog.Cancel ref={cancelRef} variant="ghost" disabled={pending}>
            {t.common.cancel}
          </AlertDialog.Cancel>
          {/* A plain button, not the kit's Action: that one closes at once, this stays open until the server answers. */}
          <Button variant="destructive" disabled={pending} onClick={confirm}>
            <Trash2 aria-hidden="true" /> {t.archive.deleteAllConfirm}
          </Button>
        </AlertDialog.Footer>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );
}
