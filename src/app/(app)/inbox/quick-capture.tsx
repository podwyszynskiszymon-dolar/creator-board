"use client";

import { Plus } from "lucide-react";
import { useRef, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { useQuickAction } from "@/components/use-quick-action";

import { createCardAction } from "../cards/actions";

/**
 * Quick capture: type an idea, press Enter, done. The field stays focused and
 * empty, ready for the next one. Details can be added later in the card panel.
 */
export function QuickCapture({ placeholder = "Capture an idea and press Enter…" }: { placeholder?: string }) {
  const { run, pending } = useQuickAction();
  const input = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const title = input.current?.value.trim() ?? "";
    if (!title) return;
    run(() => createCardAction(null, null, title), `"${title}" added to the inbox.`, () => {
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
        maxLength={200}
        placeholder={placeholder}
        aria-label="New inbox card title"
        className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-background px-4 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      <Button type="submit" disabled={pending} className="h-11 rounded-xl px-4">
        <Plus aria-hidden="true" /> <span className="max-sm:sr-only">Add</span>
      </Button>
    </form>
  );
}
