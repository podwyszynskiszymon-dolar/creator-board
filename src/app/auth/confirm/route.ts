import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { safeNextPath } from "@/lib/safe-redirect";
import { createSupabaseServerClient } from "@/server/db/server-client";

/**
 * Links in Supabase emails land here (Supabase server-side auth pattern).
 *
 * Two link styles are supported:
 * - ?code=...          (default email templates, "PKCE" flow): the code is
 *                      swapped for a session using the secret cookie that was
 *                      stored when the email was requested, so it only works
 *                      in the browser that asked for it.
 * - ?token_hash=...&type=recovery  (custom email templates, available once a
 *                      custom SMTP sender is set up).
 * - ?token_hash=...&type=invite    (a sign-up link a board owner copied for a
 *                      new person; see signUpLink in src/server/services/invites.ts).
 *
 * The user is then sent on WITHOUT the one-time value in the URL, so it never
 * ends up in browser history or logs.
 */
/** The link's values: Supabase checks the one-time values themselves; here only shape and length. */
const linkSchema = z.object({
  code: z.string().min(1).max(512).nullable(),
  tokenHash: z.string().min(1).max(512).nullable(),
  type: z.string().max(32).nullable(),
});

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const parsed = linkSchema.safeParse({
    code: params.get("code"),
    tokenHash: params.get("token_hash"),
    type: params.get("type"),
  });
  const { code, tokenHash, type } = parsed.success ? parsed.data : { code: null, tokenHash: null, type: null };
  const next = safeNextPath(params.get("next"));

  const destination = request.nextUrl.clone();
  destination.search = "";

  const supabase = await createSupabaseServerClient();
  let ok = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && (type === "recovery" || type === "invite")) {
    // "invite": the one-time link a board owner copied for a new person (src/server/services/invites.ts).
    // Either way the person then chooses a password; invitations wait on the Dashboard.
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
    destination.pathname = "/reset-password";
  }

  if (ok) {
    if (code) {
      const target = new URL(next, request.nextUrl.origin);
      destination.pathname = target.pathname;
      destination.search = target.search;
    }
    return NextResponse.redirect(destination);
  }

  destination.pathname = "/login";
  destination.search = "";
  destination.searchParams.set("error", "link");
  return NextResponse.redirect(destination);
}
