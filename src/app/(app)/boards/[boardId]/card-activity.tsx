"use client";

import Link from "next/link";

import { ActorBadge } from "@/components/actor-badge";
import { ChangeKindTile } from "@/components/change-kind-tile";
import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/locales";
import { changeKind, dayLabel, dayOf, summarize, type ActivityEntry } from "@/lib/activity";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

/**
 * The card panel's Activity tab: this card's latest changes, in the same
 * words as the Activity page (Undo lives there). Times in the viewer's zone.
 */
export function CardActivity({ entries }: { entries: ActivityEntry[] }) {
  const { t, locale } = useI18n();
  const today = useToday();
  const local = today !== null;

  if (entries.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{t.card.noActivity}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2">
        {entries.map((entry) => {
          const sentence = summarize(entry, locale);
          const time = new Date(entry.createdAt).toLocaleTimeString(INTL_LOCALE[locale], {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: local ? undefined : "UTC",
          });
          const day = dayLabel(dayOf(entry.createdAt, local), today ?? new Date().toISOString().slice(0, 10), locale);
          return (
            <li key={entry.txId} className="flex min-w-0 items-center gap-3 rounded-2xl bg-card shadow-panel dark:border px-3 py-2.5">
              <ChangeKindTile kind={changeKind(entry)} />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className={cn("text-sm break-words", entry.undone && "text-muted-foreground line-through")}>
                  {sentence}
                </span>
                <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <ActorBadge actor={entry.actor} person={entry.person} />
                  {day} · <time dateTime={entry.createdAt}>{time}</time>
                  {entry.undone && ` · ${t.activity.undoneTag}`}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <Link href="/activity" className="self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        {t.card.allActivity}
      </Link>
    </div>
  );
}
