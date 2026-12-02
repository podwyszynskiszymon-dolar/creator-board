import { describe, expect, it } from "vitest";

import { cardRef } from "@/lib/card-ref";
import { boardKeySchema } from "@/lib/schemas/boards";

describe("card IDs", () => {
  it("pads the number to 3 digits", () => {
    expect(cardRef("GAM", 12)).toBe("GAM-012");
    expect(cardRef("VID", 1)).toBe("VID-001");
    expect(cardRef("MUS", 1234)).toBe("MUS-1234");
  });

  it("accepts 2-5 letters and stores them in capitals", () => {
    expect(boardKeySchema.parse(" gam ")).toBe("GAM");
    expect(boardKeySchema.parse("PODCA")).toBe("PODCA");
    expect(boardKeySchema.safeParse("G").success).toBe(false);
    expect(boardKeySchema.safeParse("GAMES1").success).toBe(false);
    expect(boardKeySchema.safeParse("GA-M").success).toBe(false);
  });
});
