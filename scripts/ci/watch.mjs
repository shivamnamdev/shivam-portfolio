// scripts/ci/watch.mjs
// The nightly watch of the live addresses (docs/architecture/prod-watch.md). Pure: no I/O, no process access, unit tested (tests/unit/ci-watch.spec.ts).
// It builds the list of read-only checks for a phase, refuses anything that could change the site, and judges what a response looked like.
// A row never holds a page body, a cookie, a token or a query string: only a status, a host and a path.

export const ACADEMY = "academy.shivamnamdev.com";
export const ROOT = "shivamnamdev.com";
export const WWW = "www.shivamnamdev.com";
export const ALLOWED_HOSTS = Object.freeze([ACADEMY, ROOT, WWW]);
// Where Clerk's hosted sign-in lives. It is only ever read from a Location header, never requested.
export const SIGN_IN_HOST = "accounts.shivamnamdev.com";
export const PHASES = Object.freeze(["dual", "moved"]);
export const WEBHOOK_PATHS = Object.freeze(["/api/webhooks/clerk", "/api/webhooks/razorpay"]);
export const TLS_MIN_DAYS = 14;
const REDIRECTS = [301, 302, 303, 307, 308];
// Every academy path the portfolio must send on to academy once the root domain has moved (checklist Phase D). /about is left out: the portfolio may keep its own.
export const OLD_PATHS = Object.freeze(["/courses", "/learning", "/live", "/share/watch-probe", "/labs", "/admin", "/preview", "/api-docs", "/mentorship", "/privacy", "/terms", "/refund", "/contact", "/dashboard"]);
const PROTECTED_PATHS = Object.freeze(["/dashboard", "/learning", "/admin", "/api-docs"]);

/** Only https, only the three hosts, no credentials, no port. @param {string} url */
export function isAllowedUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && ALLOWED_HOSTS.includes(u.hostname) && !u.username && !u.password && !u.port;
  } catch { return false; }
}

/** Throws when a target could do more than read: another host, another method, or a POST that is not an empty webhook call. @param {any} t */
export function assertSafe(t) {
  if (!isAllowedUrl(t.url)) throw new Error(`target ${t.id}: host not allowed`);
  const u = new URL(t.url);
  if (t.method === "GET" || t.method === "HEAD") return t;
  if (t.method === "POST" && WEBHOOK_PATHS.includes(u.pathname) && u.search === "" && u.hostname === ACADEMY) return t;
  throw new Error(`target ${t.id}: method ${t.method} is not allowed`);
}

const at = (host, path) => `https://${host}${path}`;
const get = (id, host, path, expect) => ({ id, method: "GET", url: at(host, path), expect });
const redirectTo = (host, path, extra = {}) => ({ kind: "redirect", locationHost: host, locationPath: path, ...extra });

/** The checks for a phase, in a fixed order. dual: academy is official and the old address still serves. moved: the root domain belongs to the portfolio. @param {string} phase */
export function targetsFor(phase) {
  if (!PHASES.includes(phase)) throw new Error(`unknown phase "${phase}". Known: ${PHASES.join(", ")}`);
  const t = [];
  t.push(get("academy-home", ACADEMY, "/", { kind: "status", status: 200, ogUrl: at(ACADEMY, "") }));
  for (const p of ["/courses", "/labs"]) t.push(get(`academy${p}`, ACADEMY, p, { kind: "status", status: 200 }));
  t.push(get("academy-privacy", ACADEMY, "/privacy", { kind: "status", status: 200, bodyIncludes: ["purchase from", ACADEMY] }));
  for (const p of PROTECTED_PATHS) t.push(get(`academy-protected${p}`, ACADEMY, p, { kind: "signin-redirect", backTo: at(ACADEMY, p) }));
  t.push(get("academy-labs-api", ACADEMY, "/api/labs/tracks", { kind: "status", status: 200, jsonArrayAt: "data" }));
  for (const p of WEBHOOK_PATHS) t.push({ id: `academy-webhook${p.replace("/api/webhooks", "")}`, method: "POST", url: at(ACADEMY, p), expect: { kind: "refused", status: 400 } });
  if (phase === "dual") {
    t.push(get("root-to-www", ROOT, "/", redirectTo(WWW, "/")));
    t.push(get("www-home", WWW, "/", { kind: "status", status: 200, ogUrl: at(ACADEMY, "") }));
  } else {
    for (const host of [ROOT, WWW]) {
      t.push(get(`${host}-home`, host, "/", { kind: "anyOf", of: [{ kind: "status", status: 200, bodyIncludes: [ACADEMY] }, redirectTo(WWW, "/")] }));
      for (const p of OLD_PATHS) {
        const toAcademy = redirectTo(ACADEMY, p, { keepQuery: "watch=1" });
        // the bare domain may go to www first (a domain redirect in Vercel); www itself must then go to academy, and is checked on its own
        t.push(get(`${host}${p}`, host, `${p}?watch=1`, host === ROOT ? { kind: "anyOf", of: [toAcademy, redirectTo(WWW, p, { keepQuery: "watch=1" })] } : toAcademy));
      }
    }
  }
  for (const host of ALLOWED_HOSTS) t.push({ id: `tls-${host}`, method: "TLS", url: at(host, "/"), expect: { kind: "tls", minDays: TLS_MIN_DAYS } });
  return t.map((x) => (x.method === "TLS" ? x : assertSafe(x)));
}

/** The og:url of a page, or null. @param {string} html */
export function ogUrlOf(html) {
  const m = /<meta[^>]+property=["']og:url["'][^>]*>/i.exec(html ?? "");
  const c = m && /content=["']([^"']*)["']/i.exec(m[0]);
  return c ? c[1] : null;
}

const hostPath = (loc, base) => { try { const u = new URL(loc, base); return { host: u.hostname, path: u.pathname, search: u.search, u }; } catch { return null; } };
const KINDS = ["anyOf", "tls", "refused", "status", "signin-redirect", "redirect"];
const row = (id, ok, observed, reason) => (ok ? { id, ok, observed } : { id, ok, observed, reason });

/**
 * Judges one response. `seen` is what the spec observed: { status, location, body, tlsDaysLeft, error }.
 * Returns { id, ok, observed, reason? }. `observed` is a short text (status, host and path of a Location, days left): never a body, a cookie or a query.
 * @param {any} target @param {any} seen
 */
export function judge(target, seen) {
  const { id, expect: e } = target;
  if (!KINDS.includes(e.kind)) throw new Error(`unknown expectation "${e.kind}"`);
  if (seen?.error) return row(id, false, `error: ${String(seen.error).slice(0, 60)}`, "the request failed");
  if (e.kind === "anyOf") {
    const rows = e.of.map((x) => judge({ id, expect: x, url: target.url }, seen));
    return rows.find((r) => r.ok) ?? row(id, false, rows[0].observed, rows.map((r) => r.reason).join(" / "));
  }
  if (e.kind === "tls") {
    const d = seen?.tlsDaysLeft;
    if (typeof d !== "number") return row(id, false, "no certificate", "no certificate read");
    return row(id, d > e.minDays, `${d} days left`, `certificate has ${d} days left, minimum ${e.minDays}`);
  }
  const status = seen?.status;
  if (e.kind === "refused") return row(id, status === e.status, String(status), `expected ${e.status}, got ${status}`);
  if (e.kind === "status") {
    if (status !== e.status) return row(id, false, String(status), `expected ${e.status}, got ${status}`);
    const body = String(seen.body ?? "");
    const og = ogUrlOf(body);
    if (e.ogUrl && og?.replace(/\/$/, "") !== e.ogUrl.replace(/\/$/, "")) return row(id, false, `${status}, og:url ${og ? hostPath(og, target.url)?.host ?? "unreadable" : "missing"}`, `og:url is not ${e.ogUrl}`);
    for (const s of e.bodyIncludes ?? []) if (!body.includes(s)) return row(id, false, String(status), `the page does not contain "${s}"`);
    if (e.jsonArrayAt) {
      let ok = false;
      try { ok = Array.isArray(JSON.parse(body)?.[e.jsonArrayAt]); } catch { /* not JSON */ }
      if (!ok) return row(id, false, String(status), `the answer has no "${e.jsonArrayAt}" list`);
    }
    return row(id, true, String(status));
  }
  // redirects: never followed; the Location is read, and only its host and path are reported
  const to = seen?.location ? hostPath(seen.location, target.url) : null;
  const said = to ? `${status} -> ${to.host}${to.path}` : String(status);
  if (!REDIRECTS.includes(status) || !to) return row(id, false, said, `expected a redirect, got ${status}`);
  if (e.kind === "signin-redirect") {
    const back = hostPath(to.u.searchParams.get("redirect_url") ?? "", target.url);
    const ok = to.host === SIGN_IN_HOST && !!back && `https://${back.host}${back.path}` === e.backTo;
    return row(id, ok, said, `expected sign-in on ${SIGN_IN_HOST} that returns to ${new URL(e.backTo).host}${new URL(e.backTo).pathname}`);
  }
  if (e.kind === "redirect") {
    if (to.host !== e.locationHost) return row(id, false, said, `expected a redirect to ${e.locationHost}`);
    if (e.locationPath && to.path !== e.locationPath) return row(id, false, said, `expected the path ${e.locationPath}`);
    if (e.keepQuery && !to.search.replace(/^\?/, "").split("&").includes(e.keepQuery)) return row(id, false, `${said} (query lost)`, `the query ${e.keepQuery} was not kept`);
    return row(id, true, said);
  }
  throw new Error(`unhandled expectation "${e.kind}"`);   // unreachable: KINDS and the branches above list the same kinds
}
