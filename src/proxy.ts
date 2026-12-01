import { NextResponse, type NextRequest } from "next/server";

import { publicEnv } from "@/lib/env";
import { refreshSession } from "@/server/db/refresh-session";

/**
 * Runs before every page request and does two things:
 *
 * 1. Keeps the login fresh (refreshSession): renews the short-lived login token
 *    when needed and passes it on to the page and the browser.
 * 2. Attaches a strict Content-Security-Policy. A fresh random nonce is created
 *    per request. Next.js reads it from the CSP header and adds it to its own
 *    scripts, so only scripts we serve can run; an injected <script> without the
 *    nonce is blocked by the browser (XSS defence).
 *
 * Security note: this proxy does not decide who may see what. Login and
 * permission checks live in requireUser() (src/server/auth.ts), which every
 * protected page and action calls.
 */
export async function proxy(request: NextRequest) {
  // Must run first: it may update the request's cookies, which are copied below.
  const session = await refreshSession(request);

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  const supabaseHttp = publicEnv.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseWs = supabaseHttp.replace(/^https:/, "wss:");

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Dev tooling injects inline styles; production only allows nonce'd styles.
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    // Card photos are shown through short-lived signed links from Supabase Storage.
    `img-src 'self' blob: data: ${supabaseHttp}`,
    "font-src 'self'",
    `connect-src 'self' ${supabaseHttp} ${supabaseWs}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Production only: on http://localhost it would rewrite redirects to https.
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);

  // Send a renewed login (if any) to the browser, with its no-cache headers.
  session.cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
  Object.entries(session.headers).forEach(([key, value]) => response.headers.set(key, value));

  return response;
}

export const config = {
  matcher: [
    {
      // All paths except static files and prefetch requests. The MCP endpoint and the
      // OAuth discovery documents are left out: Claude sends a token, never login cookies.
      source: "/((?!_next/static|_next/image|favicon.ico|api/mcp|\\.well-known).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
