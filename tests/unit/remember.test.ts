import { describe, expect, it } from "vitest";

import { remembers, withRemember } from "@/server/db/remember";

describe("Remember me", () => {
  it("remembers unless the cookie says 0", () => {
    expect(remembers(undefined)).toBe(true);
    expect(remembers("1")).toBe(true);
    expect(remembers("0")).toBe(false);
  });

  it("keeps the lifetime when remembering", () => {
    const options = { path: "/", maxAge: 100 };
    expect(withRemember(options, true)).toBe(options);
  });

  it("drops the lifetime when not remembering, so the cookie ends with the browser", () => {
    expect(withRemember({ path: "/", sameSite: "lax", maxAge: 100, expires: new Date() }, false)).toEqual({
      path: "/",
      sameSite: "lax",
    });
  });

  it("leaves removals alone (maxAge 0 deletes the cookie)", () => {
    const removal = { path: "/", maxAge: 0 };
    expect(withRemember(removal, false)).toBe(removal);
  });
});
