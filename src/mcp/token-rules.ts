import { z } from "zod";

/**
 * Which access tokens the MCP server accepts. Pure (no network, no secrets),
 * so every rule is unit-tested. The signature itself is checked before this,
 * with the project's public key (src/mcp/auth.ts).
 *
 * Supabase OAuth tokens always say aud = "authenticated" and cannot name this
 * server, so "issued for this server" means (CLAUDE.md, decided 2026-12-01):
 * - issued by THIS project's auth server (iss), and not expired;
 * - issued through OAuth: it has a client_id. A normal browser login token has
 *   none, so a stolen website session cannot be used here;
 * - a signed-in user (role "authenticated", a user id).
 * Two-factor ("aal2 when the user has it") needs a lookup, done in auth.ts.
 */

const claimsSchema = z.object({
  iss: z.string(),
  sub: z.uuid(),
  exp: z.number(),
  role: z.literal("authenticated"),
  aud: z.union([z.string(), z.array(z.string())]),
  client_id: z.string().min(1),
  aal: z.enum(["aal1", "aal2"]).optional(),
});

export type AcceptedToken = {
  userId: string;
  clientId: string;
  expiresAt: number;
  /** "aal2" = this sign-in passed the two-factor code. */
  aal: "aal1" | "aal2";
};

export type TokenCheck = { ok: true; token: AcceptedToken } | { ok: false; reason: string };

export function checkTokenClaims(claims: unknown, expected: { issuer: string; nowSeconds: number }): TokenCheck {
  const parsed = claimsSchema.safeParse(claims);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join(".") ?? "claims";
    // A missing client_id is the common case: a browser login token sent to the MCP server.
    return {
      ok: false,
      reason: field === "client_id" ? "not an OAuth token" : `bad claim: ${field}`,
    };
  }
  const c = parsed.data;
  if (c.iss !== expected.issuer) return { ok: false, reason: "wrong issuer" };
  const audiences = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!audiences.includes("authenticated")) return { ok: false, reason: "wrong audience" };
  if (c.exp <= expected.nowSeconds) return { ok: false, reason: "expired" };
  return {
    ok: true,
    token: {
      userId: c.sub,
      clientId: c.client_id,
      expiresAt: c.exp,
      aal: c.aal ?? "aal1",
    },
  };
}

/** The issuer our tokens must come from: the project's auth server. */
export function expectedIssuer(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/auth/v1`;
}
