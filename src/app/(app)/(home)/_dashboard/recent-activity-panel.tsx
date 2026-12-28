"use client";

import { Activity, Bot } from "lucide-react";

import { ActorBadge } from "@/components/actor-badge";
import { ChangeKindTile } from "@/components/change-kind-tile";
import {
  changeKind,
  changesLabel,
  dayLabel,
  dayOf,
  describeStats,
  summarize,
  type ActivityEntry,
  type ActivityStats,
} from "@/lib/activity";
import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/locales";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

import { Panel, PanelEmpty } from "./panel";

/**
 * The latest changes by anyone (you or Claude), in the same words as the
 * Activity page (Undo lives there), one line each (the full sentence shows on
 * hover). The footer is Claude's week; with no Claude changes this week, a
 * short hint on how to connect Claude instead.
 */
export function RecentActivityPanel({
  latest,
  claudeWeek,
  connectorUrl,
  className,
}: {
  latest: ActivityEntry[];
  claudeWeek: ActivityStats;
  connectorUrl: string;
  className?: string;
}) {
  // Days and times in the viewer's time zone (UTC until the page has loaded, like Activity).
  const { t, locale } = useI18n();
  const today = useToday();
  const local = today !== null;
  const breakdown = describeStats(claudeWeek, locale);

  return (
    <Panel
      title={t.dashboard.recent}
      icon={Activity}
      link={latest.length > 0 ? { href: "/activity", label: t.dashboard.viewAll } : undefined}
      className={className}
    >
      {latest.length === 0 ? (
        <PanelEmpty>{t.dashboard.noChanges}</PanelEmpty>
      ) : (
        <ul className="flex flex-col gap-2">
          {latest.map((entry) => {
            const time = new Date(entry.createdAt).toLocaleTimeString(INTL_LOCALE[locale], {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: local ? undefined : "UTC",
            });
            const day = dayLabel(dayOf(entry.createdAt, local), today ?? new Date().toISOString().slice(0, 10), locale);
            const sentence = summarize(entry, locale);
            return (
              <li key={entry.txId} className="flex min-w-0 items-center gap-3 rounded-xl bg-muted/60 px-3 py-2.5">
                <ChangeKindTile kind={changeKind(entry)} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span
                    title={sentence}
                    className={cn("truncate text-sm font-medium", entry.undone && "text-muted-foreground line-through")}
                  >
                    {sentence}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                    <ActorBadge actor={entry.actor} person={entry.person} />
                    <span>
                      {day} · <time dateTime={entry.createdAt}>{time}</time>
                      {entry.boardName && ` · ${entry.boardName}`}
                      {entry.undone && " · undone"}
                    </span>
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-auto flex items-start gap-2 border-t pt-3 text-sm text-muted-foreground">
        <Bot className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        {claudeWeek.changes > 0 ? (
          <p>
            {t.dashboard.claudeThisWeek}{" "}
            <span className="font-semibold text-foreground tabular-nums">{changesLabel(claudeWeek.changes, locale)}</span>
            {breakdown && <> ({breakdown})</>}
          </p>
        ) : (
          <p className="min-w-0">
            {t.dashboard.claudeNoneBefore}{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs break-all text-foreground select-all">{connectorUrl}</code>{" "}
            {t.dashboard.claudeNoneAfter}
          </p>
        )}
      </div>
    </Panel>
  );
}
