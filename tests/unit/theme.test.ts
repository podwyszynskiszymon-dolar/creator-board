import { describe, expect, it } from "vitest";

import { DEFAULT_THEME, parseThemeCookie, serializeTheme, themeFromProfile } from "@/lib/theme";

describe("theme cookie", () => {
  it("round-trips a valid theme", () => {
    expect(parseThemeCookie(serializeTheme({ mode: "dark", accent: "violet" }))).toEqual({
      mode: "dark",
      accent: "violet",
    });
  });

  it("falls back to the default for anything unexpected", () => {
    for (const bad of [undefined, "", "dark", "neon.violet", "dark.orange", '"><script>', "dark.violet.extra"]) {
      expect(parseThemeCookie(bad)).toEqual(DEFAULT_THEME);
    }
  });
});

describe("themeFromProfile", () => {
  it("keeps the mode but uses the neutral accent for palette colors not offered in Settings", () => {
    expect(themeFromProfile("dark", "orange")).toEqual({ mode: "dark", accent: "indigo" });
    expect(themeFromProfile("light", "teal")).toEqual({ mode: "light", accent: "teal" });
  });
});
