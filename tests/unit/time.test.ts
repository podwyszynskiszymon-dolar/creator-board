import { describe, expect, it } from "vitest";

import { copyTitle } from "@/lib/card-copy";
import { addTimeEntrySchema, editTimeEntrySchema } from "@/lib/schemas/time";
import { elapsedSeconds, entryMinutes, formatClock, formatTracked, totalTracked } from "@/lib/time";

const CARD = "3f1c2b8e-7a4d-4e1f-9b2c-1d2e3f4a5b6c";

describe("time helpers", () => {
  it("shows a running clock as m:ss, then h:mm:ss", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(3599)).toBe("59:59");
    expect(formatClock(3909)).toBe("1:05:09");
  });

  it("counts whole seconds since the start, never below zero", () => {
    const start = "2026-12-03T10:00:00Z";
    expect(elapsedSeconds(start, Date.parse("2026-12-03T10:01:30.900Z"))).toBe(90);
    expect(elapsedSeconds(start, Date.parse("2026-12-03T09:59:00Z"))).toBe(0);
  });

  it("adds up stopped entries only, rounding once at the end", () => {
    const entries = [
      { startedAt: "2026-12-03T10:00:00Z", endedAt: "2026-12-03T10:00:40Z" },
      { startedAt: "2026-12-03T11:00:00Z", endedAt: "2026-12-03T11:00:40Z" },
      { startedAt: "2026-12-03T12:00:00Z", endedAt: null },
    ];
    // 40 s + 40 s = 80 s -> 1 minute (rounding each entry first would give 2).
    expect(totalTracked(entries)).toBe(1);
    expect(entryMinutes({ startedAt: "2026-12-03T10:00:00Z", endedAt: "2026-12-03T11:30:00Z" })).toBe(90);
    expect(entryMinutes({ startedAt: "2026-12-03T10:00:00Z", endedAt: null })).toBe(0);
    expect(totalTracked([])).toBe(0);
  });

  it("writes tracked time like estimates", () => {
    expect(formatTracked(0)).toBe("0m");
    expect(formatTracked(95)).toBe("1h 35m");
    expect(formatTracked(120)).toBe("2h");
  });
});

describe("time entry input", () => {
  const valid = { cardId: CARD, startedAt: "2026-12-03T09:00:00+01:00", minutes: 90, note: "  Level design  " };

  it("accepts a normal entry and tidies the note", () => {
    const parsed = addTimeEntrySchema.parse(valid);
    expect(parsed.note).toBe("Level design");
    expect(addTimeEntrySchema.parse({ ...valid, note: "   " }).note).toBeNull();
  });

  it("refuses zero, fractions, more than 24 hours, a bad date and unknown fields", () => {
    expect(addTimeEntrySchema.safeParse({ ...valid, minutes: 0 }).success).toBe(false);
    expect(addTimeEntrySchema.safeParse({ ...valid, minutes: 1.5 }).success).toBe(false);
    expect(addTimeEntrySchema.safeParse({ ...valid, minutes: 24 * 60 + 1 }).success).toBe(false);
    expect(addTimeEntrySchema.safeParse({ ...valid, minutes: 24 * 60 }).success).toBe(true);
    expect(addTimeEntrySchema.safeParse({ ...valid, startedAt: "yesterday" }).success).toBe(false);
    expect(addTimeEntrySchema.safeParse({ ...valid, createdBy: CARD }).success).toBe(false);
    expect(addTimeEntrySchema.safeParse({ ...valid, note: "x".repeat(201) }).success).toBe(false);
  });

  it("edits only the length and the note", () => {
    expect(editTimeEntrySchema.safeParse({ id: CARD, minutes: 30, note: "" }).success).toBe(true);
    expect(editTimeEntrySchema.safeParse({ id: CARD, minutes: 30, note: "", startedAt: valid.startedAt }).success).toBe(
      false,
    );
  });
});

describe("duplicate card title", () => {
  it("adds the suffix, shortening long titles so it still fits in 200 characters", () => {
    expect(copyTitle("Boss fight", " (copy)")).toBe("Boss fight (copy)");
    expect(copyTitle("Walka z bossem", " (kopia)")).toBe("Walka z bossem (kopia)");
    const long = copyTitle("a".repeat(200), " (copy)");
    expect(long).toHaveLength(200);
    expect(long.endsWith(" (copy)")).toBe(true);
  });
});
