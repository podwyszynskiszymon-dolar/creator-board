"use client";

import { Bot } from "lucide-react";

import { useI18n } from "@/i18n/client";

/** Claude's changes carry a small "Claude" label; your own only say "You" to screen readers. */
export function ActorBadge({ actor }: { actor: "user" | "claude" }) {
  const { t } = useI18n();
  if (actor !== "claude") return <span className="sr-only">{t.activity.youPrefix}</span>;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-caramel-soft px-2 py-0.5 text-xs font-medium text-caramel-text">
      <Bot className="size-3" aria-hidden="true" />
      Claude
    </span>
  );
}
