"use client";

import { useSyncExternalStore } from "react";

import { todayIso } from "@/lib/due-dates";

const noSubscribe = () => () => {};

/**
 * Today's date in the browser, or null while rendering on the server (which
 * does not know the viewer's time zone). React fills it in right after
 * loading, without a server/browser mismatch.
 */
export function useToday(): string | null {
  return useSyncExternalStore(noSubscribe, todayIso, () => null);
}
