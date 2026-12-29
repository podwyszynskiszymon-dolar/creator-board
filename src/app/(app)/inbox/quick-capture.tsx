"use client";

import { Plus } from "lucide-react";
import { useRef, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

import { createCardAction } from "../cards/actions";

/**
 * Quick capture: type an idea, press Enter, done. The field stays focused and
 * empty, ready for the next one. Details can be added later in the card panel.
 */
export function QuickCapture({
  placeholder,
  slim = false,
  autoFocus = false,
}: {
  placeholder?: string;
  /** The smaller version on the dashboard's crimson band. */
  slim?: boolean;
  /** Focus the field when the page opens (the phone bar's "+"). */
  autoFocus?: boolean;
}) {
  const { t } = useI18n();
  const { run, pending } = useQuickAction();
  const input = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const title = input.current?.value.trim() ?? "";
    if (!title) return;
    run(() => createCardAction(null, null, title), t.inbox.added(title), () => {
      if (input.current) {
        input.current.value = "";
        input.current.focus();
      }
    });
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <Input
        ref={input}
        autoFocus={autoFocus}
        maxLength={200}
        placeholder={placeholder ?? t.inbox.capturePlaceholder}
        aria-label={t.inbox.newCardLabel}
        className={cn(
          "min-w-0 flex-1",
          slim ? "h-11 border-transparent bg-card px-4 text-foreground outline-white" : "h-12 px-5",
        )}
      />
      <Button
        type="submit"
        disabled={pending}
        className={cn(
          slim ? "h-11 bg-frame px-5 text-white outline-white hover:bg-frame/85 max-sm:w-11 max-sm:px-0" : "h-12 px-5",
        )}
      >
        <Plus aria-hidden="true" />
        <span className="max-sm:sr-only">{t.inbox.add}</span>
      </Button>
    </form>
  );
}
