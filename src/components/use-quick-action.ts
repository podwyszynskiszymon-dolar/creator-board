"use client";

import { useTransition } from "react";

import type { QuickActionResult } from "@/app/(app)/boards/actions";
import { useToast } from "@/components/toast";

/**
 * Runs a quick server action and reports the result as a toast:
 * an error message, or a success message with "Undo".
 */
export function useQuickAction() {
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  // Generic, so onSuccess sees any extra fields an action returns (e.g. a new card's id).
  function run<T extends QuickActionResult>(
    task: () => Promise<T>,
    successMessage: string,
    onSuccess?: (result: T) => void,
  ) {
    startTransition(async () => {
      const result = await task();
      if (result.error) {
        toast({ message: result.error, tone: "error" });
        return;
      }
      toast({ message: successMessage, tone: "default", undoTx: result.undoTx });
      onSuccess?.(result);
    });
  }

  return { run, pending };
}
