import { describe, expect, it } from "vitest";

import { loginSchema, totpCodeSchema } from "@/lib/schemas/auth";

/**
 * These tests describe the rules for the hand-written task in
 * src/lib/schemas/auth.ts. They fail until loginSchema is finished.
 */
describe("loginSchema", () => {
  const valid = { email: "Me@Example.com", password: "correct horse battery" };

  it("accepts a valid login and cleans up the email", () => {
    const result = loginSchema.safeParse({ ...valid, email: "  Me@Example.com  " });
    expect(result.success).toBe(true);
    expect(result.data?.email).toBe("me@example.com");
  });

  it("keeps the password exactly as typed (no trimming)", () => {
    const result = loginSchema.safeParse({ ...valid, password: " twelve chars " });
    expect(result.data?.password).toBe(" twelve chars ");
  });

  it("rejects an invalid email", () => {
    expect(loginSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
    expect(loginSchema.safeParse({ ...valid, email: "" }).success).toBe(false);
  });

  it("rejects an email longer than 254 characters", () => {
    const long = "a".repeat(250) + "@x.io";
    expect(loginSchema.safeParse({ ...valid, email: long }).success).toBe(false);
  });

  it("requires a password of 12 to 200 characters", () => {
    expect(loginSchema.safeParse({ ...valid, password: "elevenchars" }).success).toBe(false);
    expect(loginSchema.safeParse({ ...valid, password: "x".repeat(12) }).success).toBe(true);
    expect(loginSchema.safeParse({ ...valid, password: "x".repeat(201) }).success).toBe(false);
  });

  it("gives a friendly message for a short password", () => {
    const result = loginSchema.safeParse({ ...valid, password: "short" });
    expect(result.error?.issues[0]?.message).toMatch(/12 characters/);
  });
});

describe("totpCodeSchema", () => {
  it("accepts exactly 6 digits", () => {
    expect(totpCodeSchema.safeParse(" 123456 ").data).toBe("123456");
    expect(totpCodeSchema.safeParse("12345").success).toBe(false);
    expect(totpCodeSchema.safeParse("12345a").success).toBe(false);
  });
});
