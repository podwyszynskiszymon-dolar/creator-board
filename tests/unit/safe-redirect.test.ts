import { describe, expect, it } from "vitest";

import { safeNextPath } from "@/lib/safe-redirect";

describe("safeNextPath", () => {
  it("keeps paths inside the app", () => {
    expect(safeNextPath("/boards/123")).toBe("/boards/123");
    expect(safeNextPath("/boards/123?card=9#top")).toBe("/boards/123?card=9#top");
  });

  it("falls back to / for anything else", () => {
    for (const bad of [
      undefined,
      null,
      42,
      "",
      "boards",
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/\tevil",
      "javascript:alert(1)",
      "/" + "a".repeat(600),
    ]) {
      expect(safeNextPath(bad)).toBe("/");
    }
  });
});
