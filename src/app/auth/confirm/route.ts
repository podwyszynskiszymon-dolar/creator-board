import { NextResponse, type NextRequest } from "next/server";

import { createSupabaseServerClient } from "@/server/db/server-client";

/**
 * The link in the "reset password" email lands here (Supabase server-side auth
 * pattern). Supabase's email template must point to:
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery
 *
 * The one-time token is exchanged for a session, then the user is sent on
 * WITHOUT the token in the URL (so it never ends up in history or logs).
 * Only the "recovery" type is accepted for now.
 */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");

  const destination = request.nextUrl.clone();
  destination.search = "";

  if (tokenHash && type === "recovery") {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (!error) {
      destination.pathname = "/reset-password";
      return NextResponse.redirect(destination);
    }
  }

  destination.pathname = "/login";
  destination.searchParams.set("error", "link");
  return NextResponse.redirect(destination);
}
