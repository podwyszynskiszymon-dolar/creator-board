import { describe, expect, it } from "vitest";

import { changesLabel, describeStats, type ActivityStats } from "@/lib/activity";

const none: ActivityStats = { changes: 0, cardsCreated: 0, cardsChanged: 0, cardsMoved: 0, checklistItemsAdded: 0 };

describe("describeStats", () => {
  it("lists only what happened, in a fixed order", () => {
    expect(describeStats({ ...none, changes: 9, cardsCreated: 4, cardsMoved: 2, checklistItemsAdded: 6 })).toBe(
      "4 cards created, 2 moved, 6 checklist items added",
    );
    expect(describeStats({ ...none, changes: 3, cardsChanged: 3 })).toBe("3 changed");
  });

  it("uses the singular for one", () => {
    expect(describeStats({ ...none, changes: 2, cardsCreated: 1, checklistItemsAdded: 1 })).toBe(
      "1 card created, 1 checklist item added",
    );
  });

  it("is empty when nothing countable happened (e.g. only boards or tags changed)", () => {
    expect(describeStats({ ...none, changes: 2 })).toBe("");
  });
});

describe("changesLabel", () => {
  it("counts changes in words", () => {
    expect(changesLabel(1)).toBe("1 change");
    expect(changesLabel(12)).toBe("12 changes");
    expect(changesLabel(0)).toBe("0 changes");
  });
});
