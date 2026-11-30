/**
 * Where to send someone after login, given a "next" value from a URL or form.
 *
 * Only paths inside this app are allowed. Anything else falls back to "/".
 * This blocks "open redirects": a link like /login?next=https://evil.example
 * that would send people to a look-alike site right after they signed in.
 */
export function safeNextPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 500) return fallback;

  // Must be a path on this site: starts with one "/", not "//" (another site)
  // and not "/\" (browsers treat backslashes like slashes).
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;

  // No control characters or backslashes anywhere (tricks to confuse URL parsers).
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;

  // Final check: resolving it against a dummy origin must not change the origin.
  try {
    const url = new URL(value, "http://app.invalid");
    if (url.origin !== "http://app.invalid") return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
