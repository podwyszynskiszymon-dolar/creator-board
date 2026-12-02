"use client";

import { Plus } from "lucide-react";
import { useRef, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";

import { createCardAction } from "../cards/actions";

/**
 * Quick capture: type an idea, press Enter, done. The field stays focused and
 * empty, ready for the next one. Details can be added later in the card panel.
 */
export function QuickCapture({
  placeholder,
  inputId,
  compact = false,
}: {
  placeholder?: string;
  /** Lets another button jump to this box (the dashboard's "Capture an idea"). */
  inputId?: string;
  /** Square "+" button only (the dashboard's narrow side column). */
  compact?: boolean;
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
      <input
        ref={input}
        id={inputId}
        maxLength={200}
        placeholder={placeholder ?? t.inbox.capturePlaceholder}
        aria-label={t.inbox.newCardLabel}
        className="h-12 min-w-0 flex-1 rounded-xl border border-input bg-muted/50 px-4 text-sm outline-none focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-ring/30"
      />
      <Button type="submit" disabled={pending} className={compact ? "size-12 rounded-xl p-0" : "h-12 rounded-xl px-5"}>
        <Plus className={compact ? "size-5" : undefined} aria-hidden="true" />
        <span className={compact ? "sr-only" : "max-sm:sr-only"}>{t.inbox.add}</span>
      </Button>
    </form>
  );
}
