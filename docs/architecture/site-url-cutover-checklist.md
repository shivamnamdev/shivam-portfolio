# Cutover checklist: shivamnamdev.com to academy.shivamnamdev.com

For the owner, to tick through. Reasons and background: [site-url.md](site-url.md) (section 8). The code change (`SITE_URL`, PR 202) is merged. The production soak ended on 2026-12-14, so the move is allowed once the soak log is clean (runbook section 3).

**The rule of this plan:** `shivamnamdev.com` is not touched until academy has worked well for a week. Phases A to C only add things. Phase D is the only step that is hard to undo.

**Status (2026-12-26):** Phase A done. Phase B was run on production instead of a preview (see "What changed from the first plan" below) and passed except for the open items marked in it. `NEXT_PUBLIC_SITE_URL` is set in Production, so the one-week watch of Phase C started on 2026-12-26 (earliest end 2027-01-02). `shivamnamdev.com` itself is untouched.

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

- [x] **[Dashboard]** Razorpay: add `academy.shivamnamdev.com` as the website and get it approved (it may ask to verify again; allow several days). *Approved 2026-12-26.*
- [x] **[Mac]** Note the current values so you can roll back: Clerk allowed origins, redirect URLs, webhook endpoint address, Razorpay website URL, and that Vercel has **no** `NEXT_PUBLIC_SITE_URL`. Save them outside the repo. **Vercel hides the value of every Sensitive variable after saving, so you cannot copy them.** Note the variable **names** and where each value is regenerated (Clerk keys, Supabase API settings, Razorpay keys, Gmail app password, OpenAI and YouTube keys, the admin key in the portal). Never delete or re-create an existing variable during this move: a regenerated secret breaks sign-in, payments or e-mail until it is replaced everywhere. The plan only **adds** `NEXT_PUBLIC_SITE_URL`.
- [x] **[Mac]** Back up production first (see [backup-and-restore.md](backup-and-restore.md)); the backup holds students' data, so keep it outside the repo and only on the personal Mac. Clerk has no user export on the owner's plan; the move does not change Clerk data, so the admin portal's CSV downloads (Enrolments, Learners) are the extra copy.
- [x] **[Dashboard]** Vercel, this project: add `academy.shivamnamdev.com`, add the DNS record it asks for (a CNAME at GoDaddy; it can take a while to resolve), wait for the certificate. Do not touch MX or TXT records.
- [x] **[Dashboard]** Clerk (Production instance): Domains, **Allowed subdomains**: turn it on and add **both** `academy.shivamnamdev.com` and `www.shivamnamdev.com` (the bare domain redirects to `www`, which is blocked otherwise). Check sign-in and sign-out on both. Local runs and `.vercel.app` previews use the Development instance and are not affected.
- [x] **[Dashboard]** Leave `NEXT_PUBLIC_SITE_URL` **unset** until the Phase B rehearsal. E-mails still link to the old address, which still works.
- [x] **[Dashboard]** **Check the Clerk webhook endpoint is Enabled** (Clerk, Webhooks, the endpoint) and that its recent attempts show 200. *Found on 2026-12-26: Clerk had switched it off, so no welcome e-mail and no `signup` log row for any new user, and `CLERK_WEBHOOK_SECRET` in Vercel did not match the endpoint's signing secret (400 "No matching signature found"). Fixed by copying the signing secret from Clerk into that variable, redeploying and replaying the failed messages.* Do this check before any other test, because Clerk disables an endpoint after repeated failures and nothing tells you.

**Gate A:** `https://academy.shivamnamdev.com` opens; sign-in with e-mail and with Google works; a lesson and a lab load.

## Phase B: Rehearse with the new address, without touching production

Goal: prove everything with academy links before real learners see them.

**What changed from the first plan (2026-12-26).** The plan was a preview deployment with the new address set for Preview only, with academy assigned to it. It was dropped, for two reasons found in Vercel:
- A domain can only be assigned to a branch after it is moved off **Production**, so academy would stop serving the real site for the whole rehearsal.
- A preview only gets the variables ticked for Preview. Most of ours are Sensitive and cannot be read back, so copying them means re-creating secrets.

Instead the rehearsal ran on production, which is safe because academy and the old address are the same app on the same database. The only change is `NEXT_PUBLIC_SITE_URL` (not Sensitive, so it can be read back), and the rollback is a three-minute unset and redeploy. **Do not set Deployment Protection to "All Deployments"**: it puts a Vercel login wall in front of the production domains. "Standard Protection" is the safe setting.

- [x] **[Mac]** Fresh production backup (see Phase A).
- [x] **[Dashboard]** Vercel: set `NEXT_PUBLIC_SITE_URL=https://academy.shivamnamdev.com` for **Production** (leave Sensitive unticked) and **redeploy**.
- [x] **[Claude]** Checks that need no sign-in, all passed: `og:url` is the academy address (also when the page is fetched through the old address); `/privacy` says "purchase from academy.shivamnamdev.com"; `/`, `/courses`, `/labs`, `/privacy` load; `/dashboard`, `/admin`, `/sign-in` send you to sign-in and back to academy; both webhook routes refuse an unsigned request (400); the old address still redirects to `www` and serves the site. `/api-docs` needs a sign-in, so its "Production Server" line was not looked at.
- [x] **Webhooks.** Both domains run the same project, so **one** Clerk endpoint is enough: either `https://www.shivamnamdev.com/api/webhooks/clerk` or the academy address works, as long as the URL answers without a redirect (the bare `shivamnamdev.com` redirects to `www`, and Clerk counts a redirect as a failure). **Do not add a second endpoint**: each endpoint has its own signing secret and the site knows only one (`CLERK_WEBHOOK_SECRET`), so a second one would be refused. The Razorpay webhook is optional for now.

Tests (all in a private window unless noted):

- [x] **[Dashboard]** New sign-up with a brand-new plus-address (an address that already has an account fires no sign-up event, so no welcome e-mail). **Browse Courses** in the welcome e-mail opens `academy...` `/courses`: open the copy in the sending account's **Sent** folder and hover over the button if the recipient is slow to get it.
- [x] **[Dashboard]** Sign out, sign in with e-mail, then with Google. No loop, no "origin" error. *Passed on academy and on `www`.*
- [x] **[Dashboard]** Proof that the Clerk webhook reached the site: the Clerk endpoint shows **200** for `user.created`, a `signup` row appears in the Supabase table `admin_activity_log`, and the "NEW USER SIGNUP" e-mail reaches you. **The admin Learners list proves nothing here** (it reads Clerk directly), and the portal's audit log does not show sign-ups (they go to `admin_activity_log`).
- [x] **Free enrolment** (no e-mail is sent; a free enrolment mails only if a `free-enrolment` template is saved). Done with a throw-away course: created and published through the admin API with an **admin API key** (`listed: false`, price `0`), so only an admin can open `/courses/<cohort-slug>` and everyone else gets "not found". Enrolled through the real page, the course appeared on `/learning`. Clean-up: an enrolment the admin API did not create is protected, so **only the owner's signed-in portal session can remove it** (Enrolments, Remove, second step, force). Then the cohort and course can be deleted (a cohort with learners cannot). Revoke the API key and delete the key file afterwards.
- [x] **One real payment**, same throw-away approach with a cohort priced at the minimum, **₹1** (`listed: false`): checkout opened, the course unlocked, the receipt arrived. Then refund it in Razorpay (Razorpay may keep a small fee), remove the enrolment in the portal, delete the cohort and the course. *Still to confirm by eye: both the "Access Your Dashboard" link and its text in the receipt show academy.*
- [x] **[Dashboard]** A lesson plays, `/labs` opens, a guest lab shows the sign-in dialog on Submit (covered by `tests/prod`). The certificate footer still reads `shivamnamdev.com`, by choice.
- [ ] **[Dashboard]** **Admin notification e-mail** (not the sign-up e-mail): Admin, Notifications, compose one with a link, choose an audience of **only your own account**, and use the explicit e-mail send dialog (owner only). Its e-mail link starts with `https://academy.shivamnamdev.com`, and the bell and a banner link work. Failed recipients are logged as "announcement e-mail failed" in the Vercel logs. *Not confirmed yet.*
- [ ] **[Dashboard]** Browser console on `/`, `/courses`, a lesson and `/labs`: no new blocked-by-policy or Clerk errors.
- [x] **[Mac]** `PROD_URL=https://academy.shivamnamdev.com npm run prod:session` (sign in in the window that opens), then `PROD_URL=https://academy.shivamnamdev.com npx playwright test tests/prod`. Delete `.tmp/prod-session.json` afterwards. *Result 2026-12-26: 20 passed, 2 skipped, 6 failed. The six are the Python lab tests PRD-MOB-002, 003 and 004 on both phone sizes: they wait for a "Practice" button that the first lesson of the test account does not show. The same test fails the same way on `www.shivamnamdev.com`, so it is older than the move (the tests date from 2026-11-20, the page was restyled on 2026-12-21). Not fixed here.*
- [x] **[Claude]** If any test finds a bug in the repo, I fix it on a branch with a unit test and a PR.

**Gate B:** every box above ticks, except the two open items: the admin notification e-mail and the console check. If one fails, stop; the old address is unaffected.

## Phase C: Make academy official, keep the old domain working

- [x] **[Dashboard]** `NEXT_PUBLIC_SITE_URL=https://academy.shivamnamdev.com` is set for Production and redeployed (done during Phase B, 2026-12-26; it is inlined at build time). `og:url` re-checked. Academy was never moved off Production, so there is nothing to point back.
- [ ] **[Dashboard]** Tell learners the new address and ask them to submit or copy unfinished lab and assignment code first (drafts live in the browser, per address, and cannot be moved).
- [ ] **[Dashboard]** Fix stored links, which the deploy does not change: each saved e-mail template (admin portal, E-mail templates: edit, Preview, save), banners and unsent notifications that hold `shivamnamdev.com`.
- [ ] **[Claude]** I can search the repo's data files for old links and list them for you.
- [ ] **Run on both addresses for about a week** (from 2026-12-26). New e-mails point to academy; old links still work.
- [ ] **[Dashboard]** Once a day: Clerk, Webhooks, the endpoint is still **Enabled** and shows 200s; no new red entries in the Vercel logs for `/api/webhooks/clerk`.
- [ ] **[Dashboard]** After the soak: revoke any API key made for the tests (Admin, API keys) and delete the test sign-ups in Clerk.

**Gate C (after a week):** no sign-in or payment problem in the Vercel logs, the admin Learners list and the Razorpay dashboard; the nightly Jenkins run (on the Mac, while it is awake) is green.

## Phase D: Move the root domain (the only hard step)

**Stop here if Gate C did not pass.**

- [ ] **[Dashboard]** **First, point the Clerk webhook at academy.** Edit the existing endpoint's URL to `https://academy.shivamnamdev.com/api/webhooks/clerk` (do not add a second endpoint: it gets a new signing secret). After the move `www` is the portfolio, and a redirect counts as a failure for Clerk. Same for the Razorpay webhook (Dashboard, Settings, Webhooks: edit the URL to `https://academy.shivamnamdev.com/api/webhooks/razorpay`; the secret stays, so `RAZORPAY_WEBHOOK_SECRET` does not change; if you would rather add a second one first, give it the same secret, `settleOrder` is idempotent so a double delivery enrols nobody twice). After the move, check the Vercel production logs for one delivery on the new address; a learner who pays and closes the browser is enrolled only by this webhook (SCP-169). Send a test message and see 200. ([redirect doc](site-url-phase-d-redirects.md) section 1)
- [ ] **[Portfolio]** Put the redirects in place and test them on the portfolio's preview address: every academy path from `shivamnamdev.com` **and** `www`, same path and query, **temporary** redirects. The paths, the code for the portfolio's `next.config.mjs` and the test commands are in [site-url-phase-d-redirects.md](site-url-phase-d-redirects.md). Note: `/dashboard` is not an academy page (the learner dashboard is `/learning`), so it redirects to `/learning`; `/syllabus` and the flyer image are added; `/about` is your decision.
- [ ] **[Dashboard]** Move `shivamnamdev.com` and `www` from this Vercel project to the portfolio project. Do not touch MX or TXT records.
- [ ] **[Dashboard]** `https://shivamnamdev.com` shows the portfolio with a clear link to the academy.
- [ ] **[Dashboard]** Old links in a private window each end on the right academy page: a course page, a `/share/<video>` link, `/labs`, `/learning`.
- [ ] **[Dashboard]** Mail: `shivamnamdev.com` has no MX or TXT records today (checked 2026-12-26), so there is no domain mail to break; check again only if you add mail later. One quick sign-in on academy still works.
- [ ] **[Dashboard]** Google Search Console: add the academy property, then "Change of address" for the old one.
- [ ] **[Dashboard]** Update YouTube descriptions, social bios and the WhatsApp group description.
- [ ] **[Portfolio]** After about a week with no problems, make the redirects permanent (browsers remember permanent ones).
- [ ] **[Dashboard]** Optional: remove the old address from Clerk's allowed origins.

---

## Rollback

| Where you are | How to go back |
|---|---|
| Phase A or B | Remove `academy.` from Vercel (and the extra Clerk origin). The old domain never changed. |
| Phase C (and the Phase B rehearsal on production) | Delete only `NEXT_PUBLIC_SITE_URL` in Vercel and redeploy (about three minutes), or redeploy the previous Production deployment from Vercel's Deployments page. Links return to the old address. Do not touch any other variable. |
| Phase D | Move the root and `www` back to this Vercel project and remove the portfolio's redirects. |

Nothing in the database changes at any step.
