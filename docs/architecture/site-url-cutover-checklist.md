# Cutover checklist: shivamnamdev.com to academy.shivamnamdev.com

For the owner, to tick through. Reasons and background: [site-url.md](site-url.md) (section 8). The code change (`SITE_URL`, PR 202) is merged. The production soak ended on 2026-12-14, so the move is allowed once the soak log is clean (runbook section 3).

**The rule of this plan:** `shivamnamdev.com` is not touched until academy has worked well for a week. Phases A to C only add things. Phase D is the only step that is hard to undo.

## Who does what

Every item carries a tag:

| Tag | Meaning |
|---|---|
| **[Dashboard]** | You, in a browser (Vercel, Clerk, Razorpay, DNS, Search Console). Any device where you are signed in. On an office laptop use a separate browser profile, do not save passwords, and only if your employer allows it. |
| **[Mac]** | You, on your **personal Mac** only: it holds `.env.local`, the saved production login (`.tmp/prod-session.json`) and the git-ignored backups. |
| **[Claude]** | I can do it in this repo (edit, test, PR, Jira). I cannot reach Vercel, Clerk, Razorpay or your DNS, so I never do those. |
| **[Portfolio]** | In the separate portfolio repo; I cannot edit it from here. I can write the text to paste. |

So: **you do not do everything.** The code is finished. You do the dashboard and test steps; I prepare the documents, the redirect list and the checks, and I update the repo if a test finds a bug.

Use a private window for "new visitor" checks and a plus-address (for example `you+academy1@gmail.com`) for the test sign-up.

---

## Phase A: Add academy next to the old address (old address untouched)

Start Razorpay first: it is the slowest.

- [ ] **[Dashboard]** Razorpay: add `academy.shivamnamdev.com` as the website and get it approved (it may ask to verify again; allow several days).
- [ ] **[Mac]** Note the current values so you can roll back: Clerk allowed origins, redirect URLs, webhook endpoint address, Razorpay website URL, and that Vercel has **no** `NEXT_PUBLIC_SITE_URL`. Save them outside the repo.
- [ ] **[Mac]** Back up production first (see [backup-and-restore.md](backup-and-restore.md)); the backup holds students' data, so keep it outside the repo and only on the personal Mac.
- [ ] **[Dashboard]** Vercel, this project: add `academy.shivamnamdev.com`, add the DNS record it asks for, wait for the certificate. Do not touch MX or TXT records.
- [ ] **[Dashboard]** Clerk: add `https://academy.shivamnamdev.com` to the allowed origins and redirect URLs. **Keep the old ones.** Check in the dashboard that your plan allows an app on a subdomain of its home domain.
- [ ] **[Dashboard]** Leave `NEXT_PUBLIC_SITE_URL` **unset**. E-mails still link to the old address, which still works.
- [ ] **[Dashboard]** Leave the Clerk and Razorpay webhooks where they are for now.

**Gate A:** `https://academy.shivamnamdev.com` opens; sign-in with e-mail and with Google works; a lesson and a lab load.

## Phase B: Rehearse with the new address, without touching production

Goal: prove everything with academy links before real learners see them.

- [ ] **[Dashboard]** Vercel: make a **preview deployment** of `main` with `NEXT_PUBLIC_SITE_URL=https://academy.shivamnamdev.com` set for Preview only, and assign `academy.shivamnamdev.com` to that preview (confirm in Vercel that a domain can be assigned to a branch; if not, use Phase C with the one-day rollback instead).
- [ ] **[Dashboard]** Page source of academy: `og:url` is the academy address; `/privacy` says "purchase from academy.shivamnamdev.com"; `/api-docs` "Production Server" is the academy address.
- [ ] **[Dashboard]** Point the Clerk webhook at `https://academy.shivamnamdev.com/api/webhooks/clerk` (add it as a second endpoint if Clerk allows) and, if you use one, the Razorpay webhook at `.../api/webhooks/razorpay`. Both domains run the same project, so the old address keeps receiving events.

Tests (all in a private window unless noted):

- [ ] **[Dashboard]** New sign-up with the plus-address; the welcome e-mail arrives and **Browse Courses** opens `academy...` `/courses`.
- [ ] **[Dashboard]** Sign out, sign in with e-mail, then with Google. No loop, no "origin" error.
- [ ] **[Dashboard]** The new user appears in the admin Learners list (proves the Clerk webhook reached academy).
- [ ] **[Dashboard]** Free enrolment: the e-mail link opens `academy...` `/dashboard`; the course opens.
- [ ] **[Dashboard]** One small real payment (cheapest course or a coupon you control): checkout opens, the course unlocks, the receipt arrives, "Access Your Dashboard" link and text both show academy. Then refund it in Razorpay and remove the enrolment in the admin portal. *(Tell me which course or coupon and I will name it here.)*
- [ ] **[Dashboard]** A lesson plays, the Python lab runs and submits, `/labs` opens, a guest lab shows the sign-in dialog on Submit, the certificate downloads (its footer still reads `shivamnamdev.com`, by choice).
- [ ] **[Dashboard]** `/admin` opens; send yourself one notification with a link; its e-mail link starts with `https://academy.shivamnamdev.com`; the bell and a banner link work.
- [ ] **[Dashboard]** Browser console on `/`, `/courses`, a lesson and `/labs`: no new blocked-by-policy or Clerk errors.
- [ ] **[Mac]** `PROD_URL=https://academy.shivamnamdev.com npm run prod:session` (sign in in the window that opens), then `PROD_URL=https://academy.shivamnamdev.com npx playwright test tests/prod`. Delete `.tmp/prod-session.json` afterwards.
- [ ] **[Claude]** If any test finds a bug in the repo, I fix it on a branch with a unit test and a PR.

**Gate B:** every box above ticks. If one fails, stop; the old address is unaffected.

## Phase C: Make academy official, keep the old domain working

- [ ] **[Dashboard]** Vercel: point `academy.` back at **Production**; set `NEXT_PUBLIC_SITE_URL=https://academy.shivamnamdev.com` for Production and **redeploy** (it is inlined at build time). Re-check `og:url`.
- [ ] **[Dashboard]** Tell learners the new address and ask them to submit or copy unfinished lab and assignment code first (drafts live in the browser, per address, and cannot be moved).
- [ ] **[Dashboard]** Fix stored links, which the deploy does not change: each saved e-mail template (admin portal, E-mail templates: edit, Preview, save), banners and unsent notifications that hold `shivamnamdev.com`.
- [ ] **[Claude]** I can search the repo's data files for old links and list them for you.
- [ ] **Run on both addresses for about a week.** New e-mails point to academy; old links still work.

**Gate C (after a week):** no sign-in or payment problem in the Vercel logs, the admin Learners list and the Razorpay dashboard; the nightly Jenkins run (on the Mac, while it is awake) is green.

## Phase D: Move the root domain (the only hard step)

**Stop here if Gate C did not pass.**

- [ ] **[Portfolio]** Put the redirects in place first and test them on the portfolio's preview address: every academy path from `shivamnamdev.com` **and** `www`, same path and query, **temporary** redirects. Paths: `/courses`, `/learning`, `/live`, `/share`, `/labs`, `/admin`, `/preview`, `/api-docs`, `/mentorship`, `/privacy`, `/terms`, `/refund`, `/contact`, `/dashboard`, and `/about` unless the portfolio keeps its own. *(I can write the exact rules for your portfolio's framework; tell me which one it uses.)*
- [ ] **[Dashboard]** Move `shivamnamdev.com` and `www` from this Vercel project to the portfolio project. Do not touch MX or TXT records.
- [ ] **[Dashboard]** `https://shivamnamdev.com` shows the portfolio with a clear link to the academy.
- [ ] **[Dashboard]** Old links in a private window each end on the right academy page: a course page, a `/share/<video>` link, `/labs`, `/learning`.
- [ ] **[Dashboard]** Mail to and from your domain address still works. One quick sign-in on academy still works.
- [ ] **[Dashboard]** Google Search Console: add the academy property, then "Change of address" for the old one.
- [ ] **[Dashboard]** Update YouTube descriptions, social bios and the WhatsApp group description.
- [ ] **[Portfolio]** After about a week with no problems, make the redirects permanent (browsers remember permanent ones).
- [ ] **[Dashboard]** Optional: remove the old address from Clerk's allowed origins.

---

## Rollback

| Where you are | How to go back |
|---|---|
| Phase A or B | Remove `academy.` from Vercel (and the extra Clerk origin). The old domain never changed. |
| Phase C | Unset `NEXT_PUBLIC_SITE_URL` in Vercel and redeploy. Links return to the old address. |
| Phase D | Move the root and `www` back to this Vercel project and remove the portfolio's redirects. |

Nothing in the database changes at any step.
