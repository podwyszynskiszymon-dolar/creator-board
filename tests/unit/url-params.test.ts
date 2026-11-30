import { describe, expect, it } from "vitest";

import { hrefWith } from "@/lib/url-params";

describe("hrefWith", () => {
  it("sets and removes keys, keeping the others", () => {
    const params = new URLSearchParams("q=boss&new=col1");
    expect(hrefWith("/boards/b", params, { card: "c1", new: null })).toBe("/boards/b?q=boss&card=c1");
  });

  it("returns the bare path when nothing is left", () => {
    expect(hrefWith("/boards/b", new URLSearchParams("card=c1"), { card: null })).toBe("/boards/b");
  });
});
