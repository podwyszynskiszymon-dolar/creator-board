"use client";

import { Square } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useSyncExternalStore, useTransition, type ReactNode } from "react";

import { startTimerAction, stopTimerAction } from "@/app/(app)/cards/time-actions";
import { useToast } from "@/components/toast";
import { useI18n } from "@/i18n/client";
import { elapsedSeconds, formatClock, formatTracked } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { RunningTimer } from "@/server/services/time";

/**
 * The signed-in person's running timer, shared by the sidebar, the card tiles
 * and the card panel. The layout loads it on the server; after every start or
 * stop the Server Action refreshes the layout, so this always shows the
 * database's view (no second copy of the state to keep in sync).
 */
const TimerContext = createContext<RunningTimer | null>(null);

export function TimerProvider({ running, children }: { running: RunningTimer | null; children: ReactNode }) {
  return <TimerContext value={running}>{children}</TimerContext>;
}

export function useRunningTimer(): RunningTimer | null {
  return useContext(TimerContext);
}

// --- A clock that ticks once a second -----------------------------------------
// One shared interval for every clock on the page, running only while
// something shows a clock. The server has no "now" to show (it would not
// match the browser), so it renders nothing and the browser fills it in.
let now = Date.now();
const listeners = new Set<() => void>();
let interval: number | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (interval === undefined) {
    now = Date.now();
    interval = window.setInterval(() => {
      now = Date.now();
      listeners.forEach((notify) => notify());
    }, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(interval);
      interval = undefined;
    }
  };
}

/** The current time in the browser (updates every second), or null on the server. */
export function useNow(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => now,
    () => null,
  );
}

/** "12:05" since `startedAt`, ticking. */
export function LiveClock({ startedAt, className }: { startedAt: string; className?: string }) {
  const current = useNow();
  return (
    <span className={cn("tabular-nums", className)}>{current === null ? "–:––" : formatClock(elapsedSeconds(startedAt, current))}</span>
  );
}

/** Start and stop with toasts that say what happened. */
export function useTimerActions() {
  const { t } = useI18n();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  function start(cardId: string, title: string) {
    startTransition(async () => {
      const result = await startTimerAction(cardId);
      toast(result.error ? { message: result.error, tone: "error" } : { message: t.time.started(title), tone: "default" });
    });
  }

  function stop(title: string) {
    startTransition(async () => {
      const result = await stopTimerAction();
      if (result.error) toast({ message: result.error, tone: "error" });
      else if (result.seconds === 0) toast({ message: t.time.tooShort, tone: "default" });
      else if (result.seconds)
        toast({ message: t.time.stopped(formatTracked(Math.round(result.seconds / 60)), title), tone: "default" });
    });
  }

  return { start, stop, pending };
}

/** Where the card with the running timer can be opened. */
function cardHref(timer: RunningTimer): string {
  return timer.boardId ? `/boards/${timer.boardId}?card=${timer.cardId}` : `/inbox?card=${timer.cardId}`;
}

/**
 * The running timer: which card, how long, and Stop. Nothing when no timer runs.
 * - full: at the bottom of the navigation;
 * - compact: in the phone top bar (no card name);
 * - rail: on tablets, a small clock with Stop in the narrow navigation.
 */
export function RunningTimerBar({
  variant = "full",
  onNavigate,
}: {
  variant?: "full" | "compact" | "rail";
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  const timer = useRunningTimer();
  const { stop, pending } = useTimerActions();
  if (!timer) return null;

  return (
    <div
      role="status"
      aria-label={t.time.runningOn(timer.cardTitle)}
      className={cn(
        "items-center",
        variant === "rail"
          ? "hidden flex-col gap-0.5 pb-1 md:max-lg:flex"
          : "flex gap-2 rounded-item bg-ink text-ink-foreground",
        variant === "compact" && "py-0.5 pr-0.5 pl-3",
        variant === "full" && "p-1 pl-3.5",
      )}
    >
      {/* A crimson dot that breathes while the clock runs. */}
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand motion-safe:animate-pulse" />
      {variant === "full" && (
        <Link
          href={cardHref(timer)}
          onClick={onNavigate}
          className="min-w-0 flex-1 truncate text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          {timer.cardTitle}
        </Link>
      )}
      <LiveClock startedAt={timer.startedAt} className="text-sm font-semibold" />
      <button
        type="button"
        disabled={pending}
        onClick={() => stop(timer.cardTitle)}
        aria-label={t.time.stopOn(timer.cardTitle)}
        title={t.time.stop}
        className="flex size-10 shrink-0 items-center justify-center rounded-item transition-colors hover:bg-ink-foreground/15 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 md:size-8"
      >
        <Square className="size-3.5 fill-current" aria-hidden="true" />
      </button>
    </div>
  );
}
