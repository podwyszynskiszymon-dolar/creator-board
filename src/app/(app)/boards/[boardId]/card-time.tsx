"use client";

import { Pencil, Play, Square, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { deleteTimeEntryAction, editTimeEntryAction, addTimeEntryAction } from "@/app/(app)/cards/time-actions";
import { LiveClock, useRunningTimer, useTimerActions } from "@/components/timer";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";
import { INTL_LOCALE, type Locale } from "@/i18n/locales";
import { dayLabel, dayOf } from "@/lib/activity";
import { formatEstimate, parseEstimate } from "@/lib/estimate";
import { MAX_ENTRY_MINUTES } from "@/lib/schemas/time";
import { entryMinutes, formatTracked, totalTracked } from "@/lib/time";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";
import type { TimeEntry } from "@/server/services/time";

import type { CommentPerson } from "./card-comments";
import { FIELD } from "./card-panel";

/**
 * Time tracking in the card panel: the total with Start / Stop (side area)
 * and the Time tab (add time by hand, and the history). The database keeps one
 * running timer per person and lets people change only their own entries.
 */

/** Side area: "2h 10m of 4h" and the Start / Stop button. */
export function TimeTracked({
  card,
  readOnly,
}: {
  card: { id: string; title: string; estimateMinutes: number | null; timeEntries: TimeEntry[] };
  readOnly: boolean;
}) {
  const { t } = useI18n();
  const running = useRunningTimer();
  const { start, stop, pending } = useTimerActions();
  const timing = running?.cardId === card.id;
  const total = formatTracked(totalTracked(card.timeEntries));

  return (
    <div className="flex min-h-10 flex-wrap items-center gap-2">
      <span className="text-sm tabular-nums">
        {card.estimateMinutes !== null ? t.time.ofEstimate(total, formatEstimate(card.estimateMinutes)) : total}
      </span>
      {timing && running && (
        <LiveClock
          startedAt={running.startedAt}
          className="rounded-full bg-caramel-soft px-2 py-0.5 text-xs font-semibold text-caramel-text"
        />
      )}
      {!readOnly && (
        <Button
          type="button"
          size="sm"
          variant={timing ? "default" : "outline"}
          disabled={pending}
          onClick={() => (timing ? stop(card.title) : start(card.id, card.title))}
          // While running the button turns caramel, the one accent colour, so it is easy to find.
          className={cn("ml-auto h-10 md:h-8", timing && "bg-caramel text-[#161616] hover:bg-caramel/90")}
        >
          {timing ? (
            <Square className="size-3.5 fill-current" aria-hidden="true" />
          ) : (
            <Play className="size-3.5 fill-current" aria-hidden="true" />
          )}
          {timing ? t.time.stop : t.time.start}
        </Button>
      )}
    </div>
  );
}

/** The Time tab: add time by hand, then every entry grouped by day, newest first. */
export function CardTime({
  cardId,
  entries,
  viewerId,
  people,
  readOnly,
}: {
  cardId: string;
  entries: TimeEntry[];
  viewerId: string;
  people: Record<string, CommentPerson>;
  readOnly: boolean;
}) {
  const { t, locale } = useI18n();
  const today = useToday();
  // The server does not know the viewer's time zone: it groups by UTC day, the browser by its own.
  const local = today !== null;
  const todayKey = today ?? new Date().toISOString().slice(0, 10);

  const days: { day: string; entries: TimeEntry[] }[] = [];
  for (const entry of entries) {
    const day = dayOf(entry.startedAt, local);
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }

  return (
    <div className="flex flex-col gap-5">
      {readOnly ? (
        <p className="text-sm text-muted-foreground">{t.time.viewOnly}</p>
      ) : (
        <AddTimeForm cardId={cardId} today={today} />
      )}
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.time.noEntries}</p>
      ) : (
        days.map((group) => (
          <section key={group.day} className="flex flex-col gap-2">
            <h4 className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>{dayLabel(group.day, todayKey, locale)}</span>
              <span className="tabular-nums">{formatTracked(totalTracked(group.entries))}</span>
            </h4>
            <ul className="flex flex-col divide-y rounded-xl border">
              {group.entries.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  mine={entry.personId === viewerId && !readOnly}
                  person={entry.personId ? people[entry.personId] : undefined}
                  deleted={entry.personId === null}
                  local={local}
                  locale={locale}
                />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

/** Reads the duration field; shows the parser's message in the app's language. */
function readMinutes(text: string): { ok: true; minutes: number } | { ok: false; error: string } {
  const result = parseEstimate(text);
  if (!result.ok) return result;
  if (result.minutes === null) return { ok: false, error: "Use hours and minutes, for example 45m or 1h 30m." };
  if (result.minutes > MAX_ENTRY_MINUTES) return { ok: false, error: "An entry can be at most 24 hours." };
  return { ok: true, minutes: result.minutes };
}

function AddTimeForm({ cardId, today }: { cardId: string; today: string | null }) {
  const { t, msg } = useI18n();
  const { run, pending } = useQuickAction();
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const id = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const duration = readMinutes(String(form.get("duration") ?? ""));
    if (!duration.ok) {
      setError(duration.error);
      return;
    }
    const day = String(form.get("day") ?? "");
    if (today && day > today) {
      setError(t.time.futureDay);
      return;
    }
    // Today: the work just ended. Another day: it is placed from 09:00 that day,
    // in the person's own time zone (only the day and the length matter).
    const startedAt =
      !day || day === today
        ? new Date(Date.now() - duration.minutes * 60_000)
        : new Date(`${day}T09:00:00`);
    setError(null);
    run(
      () =>
        addTimeEntryAction({
          cardId,
          startedAt: startedAt.toISOString(),
          minutes: duration.minutes,
          note: String(form.get("note") ?? ""),
        }),
      t.time.added(formatEstimate(duration.minutes)),
      () => setFormKey((key) => key + 1),
    );
  }

  return (
    <form
      key={formKey}
      onSubmit={submit}
      aria-label={t.time.addTime}
      className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/30 p-3 sm:grid-cols-[8rem_10rem_minmax(0,1fr)_auto] sm:items-end"
    >
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground" htmlFor={`${id}-duration`}>
        {t.time.duration}
        <input
          id={`${id}-duration`}
          name="duration"
          required
          placeholder={t.time.durationPlaceholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={FIELD}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground" htmlFor={`${id}-day`}>
        {t.time.day}
        {/* key: the field gets today's date once the browser knows it. */}
        <input
          key={today ?? "server"}
          id={`${id}-day`}
          name="day"
          type="date"
          required
          defaultValue={today ?? undefined}
          max={today ?? undefined}
          className={FIELD}
        />
      </label>
      <label
        className="col-span-2 flex flex-col gap-1 text-xs font-medium text-muted-foreground sm:col-span-1"
        htmlFor={`${id}-note`}
      >
        {t.time.note}
        <input id={`${id}-note`} name="note" maxLength={200} placeholder={t.time.notePlaceholder} className={FIELD} />
      </label>
      <Button type="submit" disabled={pending} className="col-span-2 h-10 sm:col-span-1">
        {t.time.add}
      </Button>
      {error && (
        <p id={`${id}-error`} role="alert" className="col-span-full text-xs text-destructive">
          {msg(error)}
        </p>
      )}
    </form>
  );
}

function clockTime(iso: string, local: boolean, locale: Locale): string {
  return new Date(iso).toLocaleTimeString(INTL_LOCALE[locale], {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: local ? undefined : "UTC",
  });
}

function EntryRow({
  entry,
  mine,
  person,
  deleted,
  local,
  locale,
}: {
  entry: TimeEntry;
  /** Your own entry on a board you can edit: Edit and Delete are shown. */
  mine: boolean;
  person: CommentPerson | undefined;
  deleted: boolean;
  local: boolean;
  locale: Locale;
}) {
  const { t, msg } = useI18n();
  const { run, pending } = useQuickAction();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const name = deleted ? t.card.deletedUser : (person?.name ?? t.card.someone);
  const runningNow = entry.endedAt === null;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const duration = readMinutes(String(form.get("duration") ?? ""));
    if (!duration.ok) {
      setError(duration.error);
      return;
    }
    setError(null);
    run(
      () => editTimeEntryAction(entry.id, duration.minutes, String(form.get("note") ?? "")),
      t.time.entrySaved,
      () => setEditing(false),
    );
  }

  return (
    <li className="flex flex-col gap-2 px-3 py-2.5">
      <div className="flex items-center gap-3">
        <Avatar name={name} src={person?.avatarUrl ?? null} size="sm" className="size-7 text-[11px]" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{name}</span>
          <span className="text-xs text-muted-foreground">
            {entry.source === "manual"
              ? t.time.byHand
              : `${clockTime(entry.startedAt, local, locale)}–${runningNow ? t.time.now : clockTime(entry.endedAt ?? entry.startedAt, local, locale)}`}
          </span>
        </div>
        {runningNow ? (
          <LiveClock startedAt={entry.startedAt} className="text-sm font-semibold text-primary" />
        ) : (
          <span className="text-sm font-medium tabular-nums">{formatTracked(entryMinutes(entry))}</span>
        )}
        {mine && !runningNow && !editing && (
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              aria-label={t.time.editEntry}
              onClick={() => setEditing(true)}
              className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring md:size-8"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
            </button>
            {confirmDelete ? (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={pending}
                onClick={() => run(() => deleteTimeEntryAction(entry.id), t.time.entryDeleted)}
                onBlur={() => setConfirmDelete(false)}
                className="h-10 md:h-8"
              >
                {t.card.yesDelete}
              </Button>
            ) : (
              <button
                type="button"
                aria-label={t.time.deleteEntry}
                onClick={() => setConfirmDelete(true)}
                className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring md:size-8"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
      {editing ? (
        <form onSubmit={save} aria-label={t.time.editEntry} className="flex flex-wrap items-end gap-2 pl-10">
          <input
            name="duration"
            required
            aria-label={t.time.duration}
            defaultValue={formatTracked(entryMinutes(entry))}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={cn(FIELD, "w-28")}
          />
          <input
            name="note"
            maxLength={200}
            aria-label={t.time.note}
            defaultValue={entry.note ?? ""}
            placeholder={t.time.notePlaceholder}
            className={cn(FIELD, "min-w-40 flex-1")}
          />
          <Button type="submit" size="sm" disabled={pending} className="h-10 md:h-8">
            {t.common.save}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)} className="h-10 md:h-8">
            {t.common.cancel}
          </Button>
          {error && (
            <p id={`${id}-error`} role="alert" className="w-full text-xs text-destructive">
              {msg(error)}
            </p>
          )}
        </form>
      ) : (
        entry.note && <p className="pl-10 text-sm break-words whitespace-pre-wrap">{entry.note}</p>
      )}
    </li>
  );
}
