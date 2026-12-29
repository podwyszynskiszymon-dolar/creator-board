"use client";

import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/locales";
import { useToday } from "@/lib/use-today";

/** "Monday, 30 November" in the viewer's own date (blank on the server, which does not know it). */
export function TodayLine() {
  const { locale } = useI18n();
  const today = useToday();
  const text = today
    ? new Date(`${today}T00:00:00Z`).toLocaleDateString(INTL_LOCALE[locale], {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      })
    : " ";
  return (
    <p className="h-5 text-sm font-medium text-white/85" aria-hidden={today ? undefined : true}>
      {text}
    </p>
  );
}
