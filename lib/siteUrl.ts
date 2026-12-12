// The platform's own public address, defined once (docs/architecture/site-url.md).
// NEXT_PUBLIC_SITE_URL is inlined at build time, so changing it needs a redeploy.
export const DEFAULT_SITE_URL = "https://shivamnamdev.com";

// Returns an origin with no trailing slash. A wrong value throws, so the build fails instead of sending wrong links.
export function resolveSiteUrl(raw: string | undefined): string {
  const value = raw?.trim();
  if (!value) return DEFAULT_SITE_URL;
  const refuse = (why: string) => new Error(`NEXT_PUBLIC_SITE_URL ${why} (got "${value}"). Use a value like ${DEFAULT_SITE_URL}`);
  let url: URL;
  try { url = new URL(value); } catch { throw refuse("is not a full address"); }
  const local = url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if (url.protocol !== "https:" && !local) throw refuse("must use https (http only for localhost)");
  if (url.username || url.password) throw refuse("must not hold a user name or password");
  if (url.pathname !== "/" || value.includes("?") || value.includes("#")) throw refuse("must not have a path, query or #");
  return url.origin;
}

// Written out in full: Next only inlines a literal process.env.NEXT_PUBLIC_* reference.
export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
export const SITE_HOST = new URL(SITE_URL).host;
