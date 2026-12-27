# Phase D: redirect rules for the portfolio (SCP-175)

When `shivamnamdev.com` and `www` move to the portfolio project, every old academy link must still land on the right academy page. The portfolio is a separate Next.js repo, so these rules are pasted there; this repo only keeps the text and a test that the path list still matches the academy's routes (`tests/unit/phase-d-redirects.spec.ts`).

Part of [site-url-cutover-checklist.md](site-url-cutover-checklist.md), Phase D.

## 1. Do these before the domain moves

1. **Point the webhooks at academy.** Today the Clerk endpoint is `https://www.shivamnamdev.com/api/webhooks/clerk`. After the move that address is the portfolio, which answers with a redirect, and Clerk counts a redirect as a failure (it then disables the endpoint). In Clerk, **edit the existing endpoint's URL** to `https://academy.shivamnamdev.com/api/webhooks/clerk`. Do not add a second endpoint: it gets a new signing secret and `CLERK_WEBHOOK_SECRET` would no longer match. Do the same for the Razorpay webhook if one is set up (`/api/webhooks/razorpay`).
2. After editing, send a test message from Clerk and check it shows 200, then do the welcome e-mail check again.
3. **No redirect rule for `/api`.** Webhooks and payment calls are never redirected.

## 2. The rule list

Paths that move to `https://academy.shivamnamdev.com`, same path and same query. Between the markers is what the test reads.

<!-- redirect-paths:start -->
- /courses
- /learning
- /live
- /share
- /labs
- /admin
- /preview
- /api-docs
- /mentorship
- /privacy
- /terms
- /refund
- /contact
- /syllabus
<!-- redirect-paths:end -->

Two single files and one alias:

| Old path | Goes to | Why |
|---|---|---|
| `/dashboard` | `/learning` | The checklist lists `/dashboard`, but the academy has no such page: the learner "dashboard" is `/learning`. Old e-mails and bookmarks may use the name. |
| `/git-batch1-flyer.jpeg` | same file on academy | Old posts may link the flyer. |
| `/about` | **your decision** | Not in the list above: the academy still has its own `/about` page. Keep the portfolio's own About, or add `about` to the list. |

`/syllabus/...` holds the syllabus PDFs (YouTube descriptions link to them), so it is in the list. The `/api/...` paths and `/labs/py-run-worker.js` are reached only from academy pages and need no rule.

## 3. The code to paste (`next.config.mjs` of the portfolio)

Works with any Next.js version that has `redirects()`. `:path*` also matches the bare path (`/courses`), and Next passes the query string through unchanged ([redirects docs](https://nextjs.org/docs/app/api-reference/config/next-config-js/redirects)).

```js
const ACADEMY = 'https://academy.shivamnamdev.com';
// Temporary (307) until the academy has run a week on the new address; then set to true (308).
const PERMANENT = false;

const ACADEMY_PATHS = [
  'courses', 'learning', 'live', 'share', 'labs', 'admin', 'preview',
  'api-docs', 'mentorship', 'privacy', 'terms', 'refund', 'contact', 'syllabus',
];

const academyRedirects = [
  ...ACADEMY_PATHS.map((p) => ({
    source: `/${p}/:path*`,
    destination: `${ACADEMY}/${p}/:path*`,
    permanent: PERMANENT,
  })),
  { source: '/dashboard', destination: `${ACADEMY}/learning`, permanent: PERMANENT },
  { source: '/git-batch1-flyer.jpeg', destination: `${ACADEMY}/git-batch1-flyer.jpeg`, permanent: PERMANENT },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // ...the portfolio's existing settings
  async redirects() {
    return [...academyRedirects /* , ...the portfolio's own redirects */];
  },
};

export default nextConfig;
```

Notes for pasting:
- If the portfolio already has a `redirects()`, merge the arrays; do not replace it.
- If the portfolio has a `proxy.ts` / `middleware.ts`, make sure it does not catch these paths first (for example by sending them to a 404 or a sign-in).
- If the portfolio has no `next.config.mjs` but a `next.config.js` or `.ts`, put the same code there.
- The rules apply on every host the portfolio answers on, so they also work on its preview address before the move, which is how to test them.

## 4. Test before the move (on the portfolio's preview address)

Replace `PREVIEW` with the preview host. Each line should print `307` and a `location:` that starts with `https://academy.shivamnamdev.com` and keeps the path and query.

```sh
for p in "/courses" "/courses/python-foundation?ref=yt" "/learning" "/live/x" "/share/abc123" "/labs/python/hello" \
         "/admin" "/preview/courses" "/api-docs" "/mentorship" "/privacy" "/terms" "/refund" "/contact" \
         "/syllabus/python-syllabus.pdf" "/dashboard" "/git-batch1-flyer.jpeg"; do
  printf '%s  ' "$p"; curl -s -o /dev/null -D - "https://PREVIEW$p" | tr -d '\r' | awk 'NR==1{s=$2} tolower($1)=="location:"{l=$2} END{print s, l}'
done
```

Also check that `/` and the portfolio's own pages still open, and that `/api/webhooks/clerk` on the portfolio is **not** redirected (it is not on the list).

## 5. Test after the move

1. Run the same loop against `https://shivamnamdev.com` and `https://www.shivamnamdev.com`. The bare domain may hop to `www` first, then to academy; that is fine.
2. Run the nightly watch in the `moved` phase once by hand (`shivam-watch`, parameter `WATCH_PHASE=moved`), then make `moved` the default in `jenkins/Jenkinsfile.watch`.
3. Check the Clerk webhook still shows 200 and sign-in on academy still works.

## 6. Making them permanent

After about a week with no problems, set `PERMANENT = true` in the portfolio and redeploy. Browsers and search engines remember a permanent redirect, so do this only when the academy addresses are final. Rolling back later then needs the old addresses served again, not just an edit.

## 7. Rollback

Move `shivamnamdev.com` and `www` back to this Vercel project (the redirect rules stay in the portfolio but are no longer reached). Point the Clerk webhook back only if you want it there; academy's address keeps working either way.
