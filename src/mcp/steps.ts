import type { Result } from "@/server/errors";

/** One saved change: a label for messages, and the service call that makes it. */
export type Step = [label: string, run: () => Promise<Result<unknown>>];

/**
 * Runs the steps in order and stops at the first failure. Each step is its own
 * database transaction (its own Activity entry and Undo), so on a failure the
 * message says which steps were already saved. Returns null when all worked.
 */
export async function runSteps(steps: Step[]): Promise<string | null> {
  const done: string[] = [];
  for (const [label, run] of steps) {
    const result = await run();
    if (!result.ok) return done.length ? `${result.error} Already saved: ${done.join(", ")}.` : result.error;
    done.push(label);
  }
  return null;
}
