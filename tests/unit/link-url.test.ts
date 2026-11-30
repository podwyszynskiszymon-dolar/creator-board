import { describe, expect, it } from "vitest";

import { linkUrlSchema } from "@/lib/schemas/cards";

/** Your task: make linkUrlSchema in src/lib/schemas/cards.ts pass these. */
describe("linkUrlSchema (your task)", () => {
  it("accepts http and https addresses and trims spaces", () => {
    expect(linkUrlSchema.safeParse("https://example.com/page?x=1").success).toBe(true);
    expect(linkUrlSchema.safeParse("http://localhost:3000").success).toBe(true);
    expect(linkUrlSchema.safeParse("  https://example.com  ").data).toBe("https://example.com");
  });

  it("rejects other kinds of links", () => {
    for (const bad of ["javascript:alert(1)", "ftp://files.example.com", "data:text/html,hi", "mailto:me@example.com"]) {
      expect(linkUrlSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("rejects text that is not a web address", () => {
    expect(linkUrlSchema.safeParse("not a link").success).toBe(false);
    expect(linkUrlSchema.safeParse("").success).toBe(false);
  });

  it("rejects addresses longer than 2000 characters", () => {
    expect(linkUrlSchema.safeParse(`https://example.com/${"a".repeat(2000)}`).success).toBe(false);
  });

  it("explains the problem in plain words", () => {
    const message = linkUrlSchema.safeParse("javascript:alert(1)").error?.issues[0]?.message ?? "";
    expect(message).toMatch(/https?:\/\//);
  });
});
