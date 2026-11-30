import { describe, expect, it } from "vitest";

import { boardNameSchema, createBoardSchema, createTagSchema } from "@/lib/schemas/boards";

/** The first describe block is the hand-written task in src/lib/schemas/boards.ts. */
describe("boardNameSchema (your task)", () => {
  it("trims spaces", () => {
    expect(boardNameSchema.safeParse("  Game  ").data).toBe("Game");
  });

  it("rejects an empty name with a friendly message", () => {
    const result = boardNameSchema.safeParse("   ");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Give the board a name.");
  });

  it("allows 60 characters but not 61", () => {
    expect(boardNameSchema.safeParse("x".repeat(60)).success).toBe(true);
    const result = boardNameSchema.safeParse("x".repeat(61));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Board names can be at most 60 characters.");
  });
});

describe("createBoardSchema", () => {
  it("only accepts known colors and icons", () => {
    expect(createBoardSchema.safeParse({ name: "Game", color: "violet", icon: "gamepad-2" }).success).toBe(true);
    expect(createBoardSchema.safeParse({ name: "Game", color: "black", icon: "gamepad-2" }).success).toBe(false);
    expect(createBoardSchema.safeParse({ name: "Game", color: "violet", icon: "skull" }).success).toBe(false);
  });
});

describe("createTagSchema", () => {
  it("requires a real board id and a short name", () => {
    const boardId = "7d4e5f6a-8b90-4e8a-9c21-3f2a9c1e5b7d";
    expect(createTagSchema.safeParse({ boardId, name: "combat", color: "red" }).success).toBe(true);
    expect(createTagSchema.safeParse({ boardId: "x", name: "combat", color: "red" }).success).toBe(false);
    expect(createTagSchema.safeParse({ boardId, name: "x".repeat(31), color: "red" }).success).toBe(false);
  });
});
