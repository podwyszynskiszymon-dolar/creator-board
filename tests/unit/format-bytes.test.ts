import { describe, expect, it } from "vitest";

import { formatBytes } from "@/lib/format-bytes";

describe("formatBytes", () => {
  it("rounds to the unit people expect", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(850 * 1024)).toBe("850 KB");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2 MB");
    expect(formatBytes(24 * 1024 * 1024)).toBe("24 MB");
  });
});
