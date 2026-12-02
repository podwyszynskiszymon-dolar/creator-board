/**
 * The signed-in person's id from their access token. The token was already
 * verified (signature, issuer, expiry) by src/mcp/auth.ts before any tool runs,
 * so reading its "sub" claim here is safe; it is only used to tell "your own"
 * boards from shared ones, never to grant access (row-level security does that).
 */
export function userIdFromToken(token: string): string {
  const payload = token.split(".")[1] ?? "";
  const claims: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  if (typeof claims === "object" && claims !== null && "sub" in claims && typeof claims.sub === "string") return claims.sub;
  throw new Error("verified token without a subject");
}
