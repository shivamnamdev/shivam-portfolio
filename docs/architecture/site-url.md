# Blueprint: one SITE_URL for the site's own address

**Status: APPROVED 2026-12-11 and built** (certificate footer kept; privacy page included). Branch `feat/site-url-config`.

## 1. Goal

The platform is moving from `shivamnamdev.com` to `academy.shivamnamdev.com`; the root domain goes to the portfolio (a separate repo). Today the address is hard-coded in the app. After this change it is defined in one place and switched with one environment variable. **Merging it changes nothing a user can see.**

## 2. Discovery answers

| Question | Answer |
|---|---|
| North Star | Switching the platform's address needs no code change |
| Integrations | Vercel environment variable only. Clerk, Razorpay and DNS are cutover work (section 8) |
| Source of truth | `NEXT_PUBLIC_SITE_URL`, with the current domain as the default |
| Delivery | Page metadata, e-mails, notification links, API docs, privacy page |
| Rules | No SQL, no new package; do not touch `.env*`; no change to pricing, access or payments |

## 3. Data shape

Input: `NEXT_PUBLIC_SITE_URL?: string`. New file `lib/siteUrl.ts`:

```ts
export const DEFAULT_SITE_URL = "https://shivamnamdev.com";
export function resolveSiteUrl(raw: string | undefined): string; // an origin, no trailing slash
export const SITE_URL: string;   // resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL)
export const SITE_HOST: string;  // new URL(SITE_URL).host
```

| Input | Result |
|---|---|
| unset, empty, spaces | the default |
| `https://academy.shivamnamdev.com` (with or without `/`) | `https://academy.shivamnamdev.com` |
| `http://localhost:3000` | accepted |
| any other `http:`, no scheme, a path, query, `#` or credentials | **throws**, so the build fails instead of sending wrong links |

`NEXT_PUBLIC_` is needed because client components read it. Next inlines it at build time (`node_modules/next/dist/docs/01-app/02-guides/environment-variables.md`), so **changing it needs a redeploy**.

## 4. Files

| File | Change |
|---|---|
| `lib/siteUrl.ts` | new |
| `app/layout.tsx` | `metadataBase`, Open Graph `url` |
| `app/api/verify-payment/route.ts` | dashboard link in the e-mail (address and visible text) |
| `app/api/webhooks/clerk/route.ts` | courses link in the welcome e-mail |
| `lib/adminApi/emailTemplates.ts` | two default template links |
| `lib/adminApi/notifications.ts` | `SITE` takes the value of `SITE_URL` |
| `app/api-docs/ApiDocsClient.tsx` | "Production Server" entry |
| `app/learning/[slug]/page.tsx` | server-render fallback |
| `app/privacy/page.tsx` | shows `SITE_HOST` |
| `tests/unit/site-url.spec.ts` | new |

## 5. Not changed

- `clerk.shivamnamdev.com` in `next.config.mjs`: it follows the Clerk dashboard, not the site address.
- The certificate footer (`app/api/generate-certificate/route.ts`): kept as the personal brand. **Owner may choose otherwise.**
- S3 file links in `data/`: bucket names, not the website.
- Tests and scripts that take `PROD_URL`.
- E-mail templates already saved in the database (checked at cutover).
- Redirects: they belong in the portfolio repo.

## 6. Tests

- `SITEURL-UNIT-001..005`: default, normalising, localhost, each refusal, `SITE_HOST`.
- `SITEURL-UNIT-006`: the files in section 4 hold no hard-coded `https://shivamnamdev.com`.
- Existing engagement and notification unit tests still pass; type-check and a production build (the repo has no ESLint config, so lint does not run).
- Not unit-testable: page markup and metadata; checked in the built page's `og:url`.

## 7. Checklist

- [x] `lib/siteUrl.ts` and its tests, passing
- [x] Replace the addresses (section 4)
- [x] Unit tests, type-check, build
- [x] CHANGELOG and CONSTITUTION log line

## 8. Cutover (separate, not part of this change)

Not before the production soak ends (2026-12-14 at the earliest).

1. Add `academy.` to this Vercel project; update Clerk (origins, redirect URLs, webhook endpoint) and Razorpay (website approval).
2. Set `NEXT_PUBLIC_SITE_URL=https://academy.shivamnamdev.com` in Vercel Production and redeploy.
3. Check saved e-mail templates, banners and notifications for old links. (`scripts/save-prod-session.mjs` already accepts any host, so it needs no change.) The full list to tick is `site-url-cutover-checklist.md`.
4. Move the root and `www` to the portfolio project, with temporary redirects there.
