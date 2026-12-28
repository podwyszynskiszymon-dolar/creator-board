"use client";

import { Bot } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { useI18n } from "@/i18n/client";
import type { ActivityPerson } from "@/lib/activity";

const PILL = "inline-flex max-w-48 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium";

/**
 * Who made a change, in the Activity views:
 * - you: nothing visible (screen readers hear "You");
 * - Claude for you: a small "Claude" pill;
 * - someone else on a shared board: their photo (or first letter) and name;
 * - Claude working for someone else: "Claude for Ana".
 * `person` is null for the viewer's own changes.
 */
export function ActorBadge({ actor, person }: { actor: "user" | "claude"; person: ActivityPerson | null }) {
  const { t } = useI18n();
  const name = person ? (person.name ?? t.activity.someone) : null;

  if (actor === "claude") {
    return (
      <span className={`${PILL} bg-caramel-soft text-caramel-text`}>
        <Bot className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{name ? t.activity.claudeFor(name) : "Claude"}</span>
      </span>
    );
  }
  if (!name) return <span className="sr-only">{t.activity.youPrefix}</span>;
  return (
    <span className={`${PILL} bg-muted pl-0.5 text-foreground`}>
      <Avatar name={name} src={person?.avatarUrl} size="xs" decorative />
      <span className="truncate">{name}</span>
      <span className="sr-only">,</span>
    </span>
  );
}
