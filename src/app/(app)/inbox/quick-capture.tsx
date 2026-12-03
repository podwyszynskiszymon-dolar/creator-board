"use client";

import { Plus } from "lucide-react";
import { useRef, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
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
  inputId,
  compact = false,
  onInk = false,
  autoFocus = false,
}: {
  placeholder?: string;
  /** Lets another button jump to this box (the dashboard's "Capture an idea"). */
  inputId?: string;
  /** Square "+" button only (the dashboard's narrow side column). */
  compact?: boolean;
  /** Drawn on the dark hero card (the dashboard): light text, caramel button. */
  onInk?: boolean;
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
      <input
        ref={input}
        id={inputId}
        autoFocus={autoFocus}
        maxLength={200}
        placeholder={placeholder ?? t.inbox.capturePlaceholder}
        aria-label={t.inbox.newCardLabel}
        className={cn(
          "h-12 min-w-0 flex-1 rounded-full border border-transparent px-5 text-sm outline-none transition-[background-color,border-color,box-shadow] duration-150 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
          onInk
            ? "bg-ink-foreground/10 text-ink-foreground placeholder:text-ink-foreground/55 hover:bg-ink-foreground/15"
            : "bg-muted focus-visible:bg-card",
        )}
      />
      <Button
        type="submit"
        disabled={pending}
        className={cn(
          compact ? "size-12 p-0" : "h-12 px-5",
          onInk && "bg-caramel text-[#161616] hover:bg-caramel/90",
        )}
      >
        <Plus className={compact ? "size-5" : undefined} aria-hidden="true" />
        <span className={compact ? "sr-only" : "max-sm:sr-only"}>{t.inbox.add}</span>
      </Button>
    </form>
  );
}
