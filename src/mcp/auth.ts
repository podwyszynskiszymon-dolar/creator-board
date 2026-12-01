import "server-only";

import { OAuthError, OAuthErrorCode, type AuthInfo, type OAuthTokenVerifier } from "@modelcontextprotocol/server";
import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env";
import type { Database } from "@/server/db/database.types";

import { checkTokenClaims, expectedIssuer } from "./token-rules";

/**
 * Checks the access token on every MCP request (the SDK's requireBearerAuth
 * calls this). Any failure becomes "401 invalid_token", which makes Claude
 * sign in again. The reason is logged for us; it is never sent to the caller.
 */

const ISSUER = expectedIssuer(publicEnv.NEXT_PUBLIC_SUPABASE_URL);
const CLIENT_OPTIONS = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};

function refuse(reason: string): never {
  console.warn("mcp: token refused", { reason });
  throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid or expired access token.");
}

/** A database client that acts as the token's user, so row-level security applies. */
export function createMcpDb(token: string) {
  return createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    ...CLIENT_OPTIONS,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export const tokenVerifier: OAuthTokenVerifier = {
  async verifyAccessToken(token: string): Promise<AuthInfo> {
    try {
      return await verify(token);
    } catch (error) {
      // Our own refusals pass through; anything unexpected (e.g. a malformed token
      // that makes the parser throw) is also just "invalid token", never a 500.
      if (error instanceof OAuthError) throw error;
      refuse("unreadable token");
    }
  },
};

async function verify(token: string): Promise<AuthInfo> {
  // 1. Signature: verified locally with the project's public key (ES256 / JWKS).
  const verifier = createClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    CLIENT_OPTIONS,
  );
  const { data, error } = await verifier.auth.getClaims(token);
  if (error || !data) refuse("signature");

  // 2. Our rules: this project, not expired, OAuth-issued (client_id), a real user.
  const result = checkTokenClaims(data.claims, {
    issuer: ISSUER,
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  if (!result.ok) refuse(result.reason);
  const accepted = result.token;

  // 3. Two-factor: a user who turned it on must have passed the code for this sign-in.
  if (accepted.aal !== "aal2") {
    const { data: user, error: userError } = await createMcpDb(token).auth.getUser(token);
    if (userError || !user.user) refuse("user lookup");
    const hasTwoFactor = (user.user.factors ?? []).some((f) => f.factor_type === "totp" && f.status === "verified");
    if (hasTwoFactor) refuse("two-factor required");
  }

  return {
    token,
    clientId: accepted.clientId,
    scopes: [],
    expiresAt: accepted.expiresAt,
    extra: { userId: accepted.userId },
  };
}
