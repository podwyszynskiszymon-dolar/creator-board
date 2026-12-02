"use client";

import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/locales";
import { useToday } from "@/lib/use-today";

/** "Mon, 30 Nov" in the viewer's own date (blank on the server, which does not know it). */
export function TodayLine() {
  const { locale } = useI18n();
  const today = useToday();
  const text = today
    ? new Date(`${today}T00:00:00Z`).toLocaleDateString(INTL_LOCALE[locale], {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    : " ";
  return (
    <p className="h-5 text-sm text-muted-foreground" aria-hidden={today ? undefined : true}>
      {text}
    </p>
  );
}

/** Jumps to the quick-capture box and puts the cursor in it (scrolls to it on phones). */
export function CaptureButton({ targetId }: { targetId: string }) {
  const { t } = useI18n();
  return (
    <Button
      className="h-11 rounded-xl px-5"
      onClick={() => {
        const input = document.getElementById(targetId);
        input?.scrollIntoView({ block: "center", behavior: "smooth" });
        input?.focus({ preventScroll: true });
      }}
    >
      <Plus aria-hidden="true" /> {t.dashboard.capture}
    </Button>
  );
}
