"use client";

import { Bot } from "lucide-react";

import { useI18n } from "@/i18n/client";

/** Claude's changes carry a small "Claude" label; your own only say "You" to screen readers. */
export function ActorBadge({ actor }: { actor: "user" | "claude" }) {
  const { t } = useI18n();
  if (actor !== "claude") return <span className="sr-only">{t.activity.youPrefix}</span>;
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
      <Bot className="size-3" aria-hidden="true" />
      Claude
    </span>
  );
}
