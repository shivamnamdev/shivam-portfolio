# Cutover runbook: turning the learner portal's flags to `database`

Applies to `PORTAL_CATALOG`, `PORTAL_LEARNING`, `PORTAL_ENGAGEMENT`, `PORTAL_COUPONS` (blueprints: [phase 5](admin-portal-phase5-learner-portal.md), [phase 6](admin-portal-phase6-cutover.md)). Do it on QA first, then production, **one flag at a time, in this order**. Every flag is a server environment variable in Vercel (never `NEXT_PUBLIC_`); a change takes effect after a redeploy. **Rollback for any step: set that flag back to `files` and redeploy.** Nothing in the database changes, so nothing needs undoing.

## 0. Once, before the first flag
1. Production SQL applied: `step4` to `step8` in `docs/testing/sql/` (the owner ran them on 2026-11-06). For plans: the `plan_id` column of `docs/SUPABASE_PLAN_COLUMN.md`.
2. `course-cta-update-3` merged to `main` (slice 5d is built on it) and the phase 4 and 5 branches merged.
3. The import has run (on `/admin/curriculum`: first "Courses and cohorts from the data files", then "Copy from the data files" for lessons; check first, then apply. The same calls exist as `POST /import/catalog` and `POST /import/curriculum`) and what you want live is **published** in the portal: courses, cohorts (prices, open or closed, private links), curriculum, settings (support phone), banners and e-mail templates if you want them.
4. Recreate the coupons you still need in the portal (**the four old file codes stop working** when `PORTAL_COUPONS` is `database`; `QA100` stays environment-driven and exists only where the QA fixture variables are set).
5. Run the check against the project the site uses (it reads counts only and prints no secret; it uses `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the environment or `.env.local`):
   `node scripts/cutover-check.mjs` (all flags) or `node scripts/cutover-check.mjs PORTAL_CATALOG` (one). Exit code 0 means every asked flag is ready, 1 means a line says why not. Fix what it names first.

> Tip: before publishing anything, open **Learner preview** in the admin sidebar (`/preview/courses`) to see every draft cohort exactly as learners will, with checkout off.

## 1. For each flag, in order: catalog, learning, engagement, coupons
| Step | Check before | Smoke after the redeploy | Watch |
|---|---|---|---|
| `PORTAL_CATALOG=database` | `cutover-check PORTAL_CATALOG` is OK | `/courses` lists the published cohorts with the prices you set; open a sales page (plans or the cohort box); the support phone on the WhatsApp button is the one in Settings; a cohort set to *not listed* is off the list, a visitor gets 404 on its URL, and the admin and its enrolled learners can open it | log lines starting `catalog:` (a line means that request fell back to the data files) |
| `PORTAL_LEARNING=database` | `cutover-check PORTAL_LEARNING` is OK | as an enrolled learner open a lesson page, the dashboard card and the live lobby; as a learner not enrolled the links route answers 403; view-source of a lesson page has no meeting or chat link | `learning:` lines |
| `PORTAL_ENGAGEMENT=database` | `cutover-check PORTAL_ENGAGEMENT` is OK | a published banner shows on its page with the countdown; the bell shows a notification you sent to yourself and marks it read; a saved e-mail template renders (owner manual case `AAPI-NTF-M-001`) | `engagement:` lines |
| `PORTAL_COUPONS=database` | `PORTAL_CATALOG` already `database`; `cutover-check PORTAL_COUPONS` is OK | the price on the page equals the price the checkout asks for; a portal coupon applies in the box; a free-coupon enrolment works; **a paid test order on QA** with Razorpay test keys completes and enrols; a one-time code is `redeemed` afterwards in the Coupons screen | `commerce:` lines (a `database prices` line means a request was priced from the files; a `coupon read failed` line means buyers saw 503) |

If a watched line appears repeatedly, stop and look before the next flag. A request that falls back is never an error page for the learner: it is answered from the data files, exactly as before the switch.

## 2. Run on QA (result log)
Run the full learner suites once with all four flags `database` and once with all `files` (`docs/testing/CHANGELOG.md` has the dated result of each run). The flags are set on the server process and on the test process: for example `PORT=3100 PORTAL_CATALOG=database PORTAL_LEARNING=database PORTAL_ENGAGEMENT=database PORTAL_COUPONS=database E2E_SEED_PERSONAS=1 npx playwright test ...` (see `tests/README.md` for the fixture variables).

### QA rehearsal result (2026-11-25, SCP-94)
Learner suites (`tests/ui/catalog dashboard discovery learning portal`, `tests/api` learning, learner, course gate, portal coupons and engagement, payment, enrolment), Chromium, one worker, dev server on port 3100, all four flags set to the same value:

| Flags | Passed | Failed | Skipped |
|---|---|---|---|
| all `database` | 338 | 30 | 17 (+4 did not run) |
| all `files` | 343 | 5 | 41 |

- **`database`, 26 of 30 failures are coupon tests.** QA has no active portal coupon (`cutover-check PORTAL_COUPONS` says NOT READY there), so the old file codes (`EXISTINGSTUDENT_BATCH03`, the 20% code) stop working, as step 4 above warns. Not a defect. Production has an active coupon (check OK).
- **`database`, other 4:** `LRN-EXM-002` and `LRN-PY-017` passed on a second run (timeouts). `CAT-UI-002` fails again: it expects the file course "Git Beginner Live Session" to be gone from the list, but the catalog import made it a portal course on QA. QA data, the test needs updating.
- **`files`, 5 failures:** `PCP-DB-008`, `PCP-UI-002` and `PRV-UI-007` are database-mode specs run in files mode (expected; `PCP-UI-002` also fails on main). `LRN-LOAD-012` passed on a second run. `LRN5B-BND-001` timed out twice in `goto` on the dev server; it then passed in files mode on the dev server and on a production build (`next build`, port 3101) in both `files` and `database` mode, together with `LRN5B-BND-002`. Cause of the timeout not proven (probably the first compile of the lesson page in a freshly started dev server).
- **Production data check (`cutover-check`, read only, secret key):** `PORTAL_CATALOG`, `PORTAL_LEARNING`, `PORTAL_ENGAGEMENT`, `PORTAL_COUPONS` all OK. A `sb_secret_` key works with the script.
- **Not done:** the flags on production were not changed; the current production values of the four flags are not known yet. Next: switch one flag at a time in the order above, recreating the coupons you still need before `PORTAL_COUPONS`.

## 3. After the soak (slice 6e, only on the owner's word)
**Production soak log:** started 2026-11-30, the day `PORTAL_COUPONS=database` was switched (all four flags `database`, owner report). 14 days proposed, so the earliest end is 2026-12-14. If a flag is set back to `files` or a fallback line appears repeatedly, the count starts again after the cause is fixed.

Count fallback lines in the production logs (the prefixes above) over the soak period (14 days proposed). With zero, the owner may ask for slice 6e, which stops reading `data/courses.ts`, `data/coupons.ts`, `data/notifications.ts` and the static curriculum at run time. That slice has its own approval; **until then the files stay the safety net**, and the old file coupon codes stay in the client bundle (SCP-53 closes with 6e).

## Known difference when `PORTAL_LEARNING=database`

The curriculum import drops what it cannot keep (listed under `dropped` in its report). For `python-beginners` it drops one assignment ("Iterator", its link is not https), so the portal course has 61 tasks where the files have 62. Certificate percent and the "x/y Completed" counter follow the source in use. The learner suites count the same way (`courseLayout` in `tests/support/learning.ts`).
