import type { NextConfig } from "next";

/**
 * Security headers sent with every response. The Content-Security-Policy is set
 * per request in src/proxy.ts because it needs a fresh nonce each time.
 */
const securityHeaders = [
  // Browsers must use HTTPS for this site for 2 years.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Do not guess file types (stops some content-sniffing attacks).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Never allow the app inside an iframe (clickjacking). CSP frame-ancestors does the same for modern browsers.
  { key: "X-Frame-Options", value: "DENY" },
  // Do not leak full URLs (which may contain ids) to other sites.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The app needs none of these browser features. Microphone may be enabled later for voice capture.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
];

const nextConfig: NextConfig = {
  // Don't advertise the framework in an "X-Powered-By" header.
  poweredByHeader: false,
  // cacheComponents / partial prerendering are off on purpose: nonce-based CSP
  // requires every page to be rendered per request (see Next.js CSP guide).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
