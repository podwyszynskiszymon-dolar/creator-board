import { describe, expect, it } from "vitest";

import { checkTokenClaims, expectedIssuer } from "@/mcp/token-rules";

const ISSUER = "https://example-project.supabase.co/auth/v1";
const NOW = 1_800_000_000;

/** Made-up claims of a valid OAuth token; each test changes one thing. */
const valid = {
  iss: ISSUER,
  sub: "11111111-1111-4111-8111-111111111111",
  exp: NOW + 600,
  role: "authenticated",
  aud: "authenticated",
  client_id: "9a8b7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d",
  aal: "aal1",
};

const check = (claims: unknown) => checkTokenClaims(claims, { issuer: ISSUER, nowSeconds: NOW });

describe("checkTokenClaims", () => {
  it("accepts a valid OAuth token and returns who it is for", () => {
    expect(check(valid)).toEqual({
      ok: true,
      token: { userId: valid.sub, clientId: valid.client_id, expiresAt: valid.exp, aal: "aal1" },
    });
  });

  it("refuses a normal browser login token (no client_id)", () => {
    const browserToken: Record<string, unknown> = { ...valid };
    delete browserToken.client_id;
    expect(check(browserToken)).toEqual({ ok: false, reason: "not an OAuth token" });
  });

  it("refuses a token from another Supabase project", () => {
    expect(check({ ...valid, iss: "https://other.supabase.co/auth/v1" })).toEqual({
      ok: false,
      reason: "wrong issuer",
    });
  });

  it("refuses an expired token", () => {
    expect(check({ ...valid, exp: NOW })).toEqual({ ok: false, reason: "expired" });
  });

  it("refuses anonymous or service tokens and odd audiences", () => {
    expect(check({ ...valid, role: "anon" }).ok).toBe(false);
    expect(check({ ...valid, aud: "something-else" })).toEqual({ ok: false, reason: "wrong audience" });
    expect(check({ ...valid, aud: ["authenticated"] }).ok).toBe(true);
  });

  it("refuses garbage", () => {
    expect(check(null).ok).toBe(false);
    expect(check({ ...valid, sub: "not-a-uuid" }).ok).toBe(false);
  });

  it("treats a missing aal as aal1 (no two-factor proof)", () => {
    const noAal: Record<string, unknown> = { ...valid };
    delete noAal.aal;
    const result = check(noAal);
    expect(result.ok && result.token.aal).toBe("aal1");
  });
});

describe("expectedIssuer", () => {
  it("is the project's auth server address", () => {
    expect(expectedIssuer("https://example-project.supabase.co/")).toBe(ISSUER);
  });
});
