# Testing Docs Changelog

Append only. One line per significant change to a testing PRD, plan, spec or the registry. Format: `YYYY-MM-DD — change — reason`.

## 2026-10-27

- Created `docs/testing/` as the single home for testing PRDs, registry and history — keep all docs in one place and trace every feature (BLAST).
- Imported PRD 01 *Authentication & Access Control* from `~/Downloads` (version dated Sept 5, 2026) unchanged → `prd/01-ui-authentication-access-control.md`.
- Imported PRD 02 *Public Pages & Navigation* → `prd/02-ui-public-pages-navigation.md`. Edits: removed Markdown export escapes (`\#`, `\-`, `\|`) so it renders; product URL `app.vwo.com` → `shivamnamdev.com` (copy error); "patent paths" → "pattern paths"; removed the trailing AI offer text ("If you want, I can also generate…").
- Moved PRD 03 *Course Discovery & Pricing* from `docs/PRD_COURSE_DISCOVERY_PRICING_TESTING.md` → `prd/03-ui-course-discovery-pricing.md` (`git mv`, history kept). Updated the two links in `docs/PRD_TM_DIGITAL_LEARNING_PLATFORM.md`.
- Added PRD 04 *Checkout Flow* (draft) from `components/ActiveCohorts.tsx`, `create-order`, `verify-payment`, `enroll-free`, PRD §5.4 / §13. New: state model, 36 scenario IDs (CK-01…CK-36), testing weightage, environment/testability requirements (TR-1…TR-8), 10 risks.
- Added `README.md` (precedence, registry, workflow, open decisions) and `TEMPLATE.md`.
- Findings from the code review for PRD 04 (see also `docs/blast/findings.md`): all courses closed (no testable checkout); button re-enabled while Razorpay overlay is open and no `ondismiss`; success modal copy says "payment is verified" for free enrollments; modal routes to `/learning` not `/learning/[slug]`; no Razorpay webhook fallback for "paid but not enrolled"; coupons have no expiry/usage limit.

- Owner review: PRD 04 accepted as written → status `PRD ready`.
- D1 deferred (keep the three courses; revisit with the course/UI/CTA enhancement phase). Added PRD 04 §15.3 *Execution Readiness*: only CK-03 and CK-05 can run while all cohorts are closed; the rest are `test.fixme` pointing to TR-1.
- D2 decided: added `TEST_DATA.md` with personas V1, V2, U1, S1, A1, C1, C2, SL1, SL2. Discrepancy found: the persona table says `financial.bazar@gmail.com`, `app/api-docs/page.tsx` says `financetrail.bazar@gmail.com` (Q1). Admin `shivamnamdev.corp@gmail.com` confirmed against `lib/admin.ts`.
- D3 decided: dedicated QA Supabase project exists; required variable names recorded in `TEST_DATA.md` (values stay out of the repo). Note: `lib/supabaseAdmin.ts` falls back to the anon client when `SUPABASE_SERVICE_ROLE_KEY` is missing, so QA must set it.
- D4 decided: emails go to the owner's inbox, filtered by subject label; tests use an identifiable subject prefix (TR-2).

- Answers: Q1 `financetrail.bazar@gmail.com` (S1; `TEST_DATA.md` corrected). Q2/Q3: real courses stay closed; add a QA fixture course and a QA-only 100% coupon (D1 refined, proposal in `TEST_DATA.md`, awaiting go-ahead). Q4: sign-in strategy documented (Clerk sign-in token preferred, passwords as fallback). Q5: local Clerk is a development instance; remaining checks listed.
- Existing test cases for PRDs 01–03 are in xlsx outside the repo; to be read, mapped to PRD scenario ids and, once the scope is complete, automated (Q6).
- Moved this work to branch `docs/testing-hub` (branched from `main` after PR #58 merged).

## 2026-10-27 (later)

- Owner replies: sign-in may be Google or direct; local keys are development/test only (production keys exist only in Vercel); use `~/Downloads` for the xlsx files.
- Read-only Clerk lookup (development instance, 3 users in total): `shivamnamdev.corp@gmail.com`, `shivamnamdev.edu@gmail.com`, `mavish.ps8@gmail.com` found; `financetrail.bazar@gmail.com` (and `financial.bazar`) **not found** (Q8). Ids recorded in `TEST_DATA.md`.
- Read the three workbooks (stdlib parser in the scratchpad, nothing installed): **517** cases, 353 passed / 5 failed / 16 NA / 143 not run. Added `CASE_INVENTORY.md` with per-sheet counts, automation readiness, failures, bugs and persona conflicts. `AUTH-PUB-006` / SCP-27 is stale (fixed in `01bbeee`).
- Built the QA fixture (D1 done): `data/courses.ts` (`qa-checkout-sandbox`, ₹10 / $1), `data/coupons.ts` (`QA100`, fails closed without user ids), `/courses` hides it; gate `NEXT_PUBLIC_QA_FIXTURES=1`. Verified: flag off 41 passed / 5 skipped; flag on 46 passed / 1 skipped; Razorpay test orders ₹10 and $1 created.
- Test infrastructure: `playwright.config.ts` honours `PORT` and uses `.next-e2e` as build dir for non-default ports (`next.config.mjs` `distDir`), so a flagged run never shares `.next` with a dev server on 3000; `tsconfig.json` pre-declares `.next-e2e/types`. Added `tests/unit|ui|api/qa-fixture.spec.ts`.
- Found while testing: a dev server was already on port 3000, and Playwright reused it, hiding the fixture from the server. Hence the `PORT` option.

## 2026-10-27 (automation batch 1)

- Owner answers: Q7 agreed (namespaced personas); Q8 `financetrail.bazar@gmail.com` added to the QA Clerk instance (verified, id recorded); Q9 failures never block automation, an Allure report of failures is produced at the end; Q10 fix SCP-29 now; start automating the existing manual cases.
- **SCP-29 fixed**: `/api-docs` is now a server component that redirects non-admins before any Swagger code or spec is sent (`app/api-docs/page.tsx`, spec moved to `ApiDocsClient.tsx`). The four-email client-side allowlist is gone. 4 tests.
- **Sign-in without Google**: `tests/support/clerk.ts` mints a Clerk sign-in token and redeems it (verified on Clerk v4 for Google-only accounts, also through the hosted sign-in page); refuses non-`sk_test_` keys.
- **Persona seeding**: `tests/support/global-setup.ts` / `global-teardown.ts` snapshot, seed and restore `user_enrollments` for edu, mavish, bazar (admin untouched). Verified: the 5 original QA rows are back with their original ids and timestamps after a full run.
- **Allure 3** (`allure-playwright@3.6.0`, `allure@3.22.1`, Node only): `npm run report:allure`; CI uploads `allure-report/`.
- **PRD 01 automated**: 203 of 204 unique case ids (505 unique ids across the 3 workbooks, 517 rows) in `tests/ui/auth/*.spec.ts`, titles carry the case ids. `AUTH-PROT-004` is `test.fixme` (no public link to a protected route). Cases that were "Failed" or "NA" manually (`AUTH-MW-005/006/007`, `AUTH-INVALID-005/006`, `AUTH-PUB-006`) pass automatically.
- Full Chromium run with seeding and the QA fixture: **155 passed, 2 skipped, 0 failed** (6.1 min).
- Workbooks converted to `docs/testing/cases/*.csv`; `scripts/case-coverage.mjs` writes `docs/testing/COVERAGE.md`.
- Finding: there is no admin link in the navigation, even for the admin (admin must type `/admin`); recorded in `access-control.spec.ts` (`AUTH-UI-004`).

## 2026-10-27 (automation batch 2: PRD 02, no-login sheets)

- Owner: Q11 yes (start with the no-login PRD 02 sheets).
- Added `tests/ui/public/` (3 specs, 71 tests): landing, primary navigation, legal pages, security boundary, catalog and discovery, reliability, performance budgets (4 s on a warmed dev server), mobile navigation (390x844) and keyboard accessibility. PRD 02 coverage: 95 of 161 case ids (59%); overall 298 of 505 (59%).
- Result of the consolidated run (Chromium, seeded personas, QA fixture on): **68 passed, 3 failed**. The failures are real findings, left failing so they show in Allure:
  - `PUB-LAND-006`: the homepage has no testimonials / social-proof section (testimonials exist on course pages only; `components/Testimonials.tsx` is unused, PRD section 13 E5).
  - `PUB-MOB-015`: on a phone the floating WhatsApp bubble covers the "Terms of Service" footer link, so it cannot be tapped.
  - `PUB-A11Y-011`: icon-only controls have no accessible name (for example the mobile menu toggle).
- Manual "Failed" cases that now pass automatically: `PUB-LAND-008` (homepage to discovery), `PUB-MOB-008` (Log In on mobile). `PUB-A11Y-010` (Python lab close button by keyboard, SCP-32) is a Learning Lab case.
- Test-infrastructure notes: `signInAs` is viewport-agnostic (account button, not the desktop-only Dashboard link); `alert()` dialogs need a handler registered before the click; clicks right after navigation need `networkidle` (hydration); footer links on mobile are tapped by coordinates.

## 2026-10-28 (automation batch 3: PRD 03)

- Added `tests/unit/discovery-pricing-rules.spec.ts` and `tests/ui/discovery/` (`catalog-cards`, `pricing-currency-coupon`, `checkout-flow`, `checkout-real-db`) plus `tests/support/checkout.ts` (mocked Razorpay stub, dialog/page-error trackers, in-page click-to-paint timer).
- Coverage: **134 of 140** PRD 03 ids automated; 6 are `test.fixme` (`CDP-COUP-007/008`, `CDP-E2E-006` need coupon expiry / usage limit; `CDP-ERR-002/003/008` assume a coupon API, but coupons are validated in the browser).
- Strategy: payment calls are mocked in the browser (no money, no popup); free enrolment, enrolled state, real order amounts and forged-signature checks run against the app's own API and the QA Supabase with the edu persona (rows always removed). UI-only tests use the mavish persona so they never overlap with the DB-writing file (lesson from run 1: two files sharing one persona raced).
- Result (Chromium, seeded, fixture on, 2 workers; flaky sign-ins pass on retry): **8 genuine failures, rest passing**:
  - `CDP-003/005`, `CDP-008`/`CDP-CUR-003`, `CDP-009/010`: catalog cards show title, status, duration, price only: no instructor, rating, currency toggle or quick preview.
  - `CDP-PAY-007`/`RED-001`/`RED-003`/`E2E-001`, `CDP-FREE-006`/`RED-002`: the success screen sends the learner to `/learning`, not `/learning/[slug]`.
  - `CDP-RACE-003`: 6 concurrent `/api/enroll-free` calls created 4 to 6 rows for one user and course (check-then-insert race, no unique constraint).

## 2026-10-29 (PRD 05: Free Enrollment Flow)

- Owner asked for the next PRD from the topic list; PRD 04 already exists (Checkout), so the next topic, **Free Enrollment Flow**, became `prd/05-ui-free-enrollment-flow.md` (status: draft, awaiting owner review).
- 36 scenarios `FE-01…FE-36`, 8-state model F1…F8, weightage (idempotency and server rules 20% each), risks R-FE-1…10, readiness. About 20 scenarios map to PRD 03 cases that are already automated (listed in section 10), so nothing is written twice.
- Risks recorded from earlier runs: duplicate rows under concurrency (R-FE-1), modal says "payment verified" (R-FE-2), redirect to `/learning` (R-FE-4, SCP-42), all coupons shipped in the client bundle (R-FE-5), public coupons without expiry/limit (R-FE-6), no email on the free path (R-FE-8).
- Added the owner's full product-wide precedence list (UI → API → Database → Performance, 12-step production order) to `docs/blast/task_plan.md` and `docs/blast/progress.md` so the roadmap is kept with the history.

## 2026-10-29 (manual test cases: PRD 04 workbook)

- Owner approved: PRD 04 first; Automated column instead of pre-filled results; personas per workbook (CHK.*).
- Built `docs/testing/workbooks/[UI] Checkout Flow Testing.xlsx` (same layout as the PRD 01-03 workbooks): sheet "Test User Data", 10 case sheets, "Traceability to Functional Requirements" with COUNTIF coverage and a status chart. Columns: TC ID, Scenario, Preconditions, Steps, Expected Result, Priority, Result (dropdown Passed/Failed/NA), plus two new ones: PRD Scenario (CK-xx) and Automated (existing spec or `CDP-…` case id, or No).
- **114 cases** (`CHK-ENTRY/ORDER/AMT/PAY/FAIL/IDEM/POST/XB/REAL/E2E-nnn`) cover CK-01 to CK-36; also `docs/testing/cases/prd04-checkout.csv`; `scripts/case-coverage.mjs` now reports PRD 04 (0% automated until test titles carry `CHK-` ids; about 35 cases are already covered by tests under PRD 03 ids, listed in the Automated column).
- Generator: `scripts/workbooks/build_workbook.py` + `prd04_cases.py` (needs `openpyxl`, kept out of `package.json`; run it from a scratch venv). Edit the case content in `prd04_cases.py` and re-run to regenerate.
- Known expectations written into cases: PRD 04 says the modal routes to `/learning` while PRD 03 says `/learning/[slug]` (SCP-42); fixed coupons make the QA course free, so non-zero fixed-coupon integrity cannot be tested on C1; FAIL-005 and FAIL-010 document accepted gaps R-CK-5 and R-CK-3.

## 2026-10-29 (batch 4: redirect decision, tagging, PRD 05 workbook, real gateway)

- **Decision (owner): after payment or free enrolment the learner goes to `/learning`** (the dashboard, which lists the new course). PRD 03 section 4.6 and its CSV expectations, PRD 04 R-CK-7, PRD 05 and the READMEs were corrected; tests `[CDP-PAY-007]`, `[CDP-FREE-006]` and related now assert `/learning` plus the dashboard (and, in the database run, that the dashboard lists the new course). The original workbook (`.xlsx`) wording was not changed by me. Jira SCP-42 was rewritten: it now covers only the "payment is verified" copy and the stale enrolled state on free enrolments (priority Low).
- Tagged the existing tests with `CHK-` ids (30 titles). `case-coverage.mjs` now understands `CHK-` and `FRE-`: PRD 04 at 53 of 114 automated.
- Built `docs/testing/workbooks/[UI] Free Enrollment Flow Testing.xlsx` (PRD 05): 71 cases, 8 sheets, ids `FRE-CTA/REQ/SUC/POS/IDEM/ERR/MOB/E2E-nnn`, personas V1, B1, B2, S1, A1; CSV `cases/prd05-free-enrollment.csv`; generator `scripts/workbooks/prd05_cases.py`.
- **Real Razorpay test mode works** (owner supplied `rzp_test_` keys): `checkout-real-gateway.spec.ts` (4 tests, opt-in `E2E_REAL_GATEWAY=1`, ~2 min) covers the real overlay, a successful test-card payment (row created, success modal), the failure button (message, nothing granted) and the live-key guard. Details in `TEST_DATA.md`. Run in Chromium, all 4 passed.

## 2026-10-30 (PRD 06: Student Dashboard & Course Access)

- Wrote `prd/06-ui-student-dashboard-course-access.md` (draft, awaiting owner review): 8-state dashboard model plus 4 lobby states, 18 functional requirements, 15 acceptance criteria, 42 scenarios `SD-01…SD-42` (about 10 already covered by PRD 01 access automation), weightage (course list 25%, access to live/recordings 20%), 10 risks, readiness.
- Findings recorded as risks: course `whatsappLink` and `liveLink` are in the public JS bundle (R-SD-2, not yet ticketed); an enrollment-request failure shows the empty state, so a paying learner may think the purchase failed (R-SD-4); streak/name/email are written from the browser and the leaderboard reads `user_stats` directly (R-SD-3); four owner/test emails are hard-coded in the page (R-SD-5); UTC date logic for streaks (R-SD-7).
- No code changed.

## 2026-10-30 (PRD 06 approved + workbook, PRD 07)

- Owner approved PRD 06. Built `docs/testing/workbooks/[UI] Student Dashboard & Course Access Testing.xlsx`: **82 cases**, 9 sheets, ids `DSH-STATE/CARD/CHG/STAT/RES/LOB/ERR/MOB/E2E-nnn`; CSV `cases/prd06-student-dashboard.csv`; generator `scripts/workbooks/prd06_cases.py`.
- Jira: created SCP-45 (course WhatsApp/live links readable without enrolling) and SCP-46 (dashboard shows the empty state when the enrollment request fails) from PRD 06 risks R-SD-2 and R-SD-4.
- Wrote `prd/07-ui-learning-experience.md` (draft): 10-state page model, 20 requirements, 15 acceptance criteria, 60 scenarios `LX-01…60`, weightage (Python lab 20%, progress 15%, exam/locks/certificate 15%), 10 risks (browser-side progress and exam gate R-LX-1, four external dependencies R-LX-2, mobile SCP-33/34, keyboard SCP-32, mock AI tutor, missing likes table).
- Owner plan for today: finish all PRDs and manual test cases first, automate afterwards.
- Jira stories updated with results: SCP-4, 5, 6, 7 (moved to In Progress); SCP-8 and SCP-9 below.

## 2026-10-30 (batch 5: PRD 07 workbook, PRD 08 and workbook)

- Built `[UI] Learning Experience Testing.xlsx` (PRD 07): **107 cases**, 10 sheets, ids `LRN-LOAD/PLY/TAB/PY/GIT/AI/EXM/EXT/MOB/E2E-nnn`; CSV `prd07-learning-experience.csv`.
- Wrote `prd/08-ui-admin-portal.md` (draft): 9-state portal model, 18 requirements, 14 acceptance criteria, 45 scenarios `AD-01…45` (AD-01…03 already covered by PRD 01), weightage (admin-only access/data exposure 25%, manual enrollment 25%, KPI/table accuracy 20%), 10 risks (browser-side table reads R-AD-1, KPI drift R-AD-4, single hard-coded admin and a case-sensitive page check R-AD-5/6).
- Built `[UI] Admin Portal Testing.xlsx` (PRD 08): **83 cases**, 8 sheets, ids `ADM-GATE/KPI/TBL/PRG/ASG/ENG/ENR/RSL/MOB/E2E-nnn`; CSV `prd08-admin-portal.csv`.
- All UI PRDs (01 to 08) now exist and have manual cases: new workbooks 04 to 08 hold 114 + 71 + 82 + 107 + 83 = **457 cases**; with PRDs 01 to 03 (505) the manual suite is **962 cases**. `scripts/case-coverage.mjs` tracks every workbook.
- Next (owner plan): review the PRDs, then automate.

## 2026-10-30 (automation)

- PRD 06 automation started: `tests/ui/dashboard/dashboard-learners.spec.ts` (read-only, S1/S2/A1/V1) and `dashboard-edu-writes.spec.ts` (U1/M1 grants, one worker), helper `tests/support/dashboard.ts`. 61 of 82 cases tagged; 30 tests pass, 1 `test.fixme` (DSH-ERR-001 = SCP-46). Note: course titles in the workbook (e.g. "Python Beginners Batch 2") differ from the data (`Python Live Session (Batch 2)`); tests use the data titles.
- PRD 07 automation started: `tests/ui/learning/learning-readonly.spec.ts` (Git course learner S1, admin, visitor, mocked YouTube/GitHub) and `learning-python-writes.spec.ts` (mavish: progress, Q&A, lab entry; progress rows snapshotted and restored), helper `tests/support/learning.ts`. Result: 21 pass, 1 `test.fixme` (LRN-EXT-001: a failed YouTube Data API request leaves the sidebar empty instead of showing fallback titles). Not yet automated: Python run/submit/solution, Git simulator, exam/certificate, Share, likes.
- PRD 07 lab automation: Python lab (run, errors, infinite loop, visualise, files, submit/update/solution, progress %) added to `learning-python-writes.spec.ts`; new `learning-git-lab.spec.ts` (simulator commands, graph, submit, AI request). Learning suite: 36 pass, 2 `test.fixme` (SCP-47 YouTube failure, SCP-48 reload shows starter code).
- PRD 07 exam/certificate: new `tests/ui/learning/learning-exam.spec.ts` (Course C, edu with a temporary grant; exam state seeded through the service role): locked/unlocked advanced lessons, exam attempts counter, failed attempt row, five-attempts refusal, certificate offered only at 100% and downloaded as PDF, certificate failure alert. 10 pass, 1 `test.fixme` (LRN-TAB-011: the course page has no like button; `toggleLike()` is never called). A real exam *pass* through the auto-grader is not automated (needs the full solution), so pass is seeded.

## 2026-10-30 (PRD 04/05 automation)

- Logged SCP-49 (course page has no like button; LRN-TAB-011 `test.fixme`).
- PRD 04: new `tests/ui/discovery/checkout-paid-gaps.spec.ts` (closed cohort, visitor prompts, order/verify error paths, overlay options, success modal, mobile, keyboard) and `payment-api-guards.spec.ts` (401, closed/unknown course, restricted and invalid coupon, wrong signature; all refused before anything is written). Coverage 53 → 87 of 114.
- PRD 05: new `tests/ui/discovery/free-enrollment.spec.ts` (price/CTA states, coupon replacement, wrong-account coupon, keyboard, modal, network failure, mobile) and FRE ids added to the existing real-DB and mocked free-enrolment tests. Coverage 0 → 52 of 71. `test.fixme`: FRE-SUC-004 (SCP-42) and FRE-MOB-002 (ticket pending: ~10 px sideways scroll at 390 px once QA100 is applied).
- Still open for PRD 04/05: Firefox/WebKit smoke, receipt email, activity-log/admin checks, stale-tab and refresh-while-processing, two-tab and concurrent verification, real-order cases that need Razorpay test keys.
- PRD 04/05 leftovers: new `checkout-real-flows.spec.ts` (edu, QA database): free enrolment (server derives the course, activity log, reload/dashboard/course page, stale tab, retry after failure, fixed public coupon, refresh/coupon/currency changes mid-request) and paid orders with real Razorpay TEST-mode orders and a signature computed from the test secret (order bound to buyer and course, no-notes order refused, verified INR/USD payment, repeat verification adds nothing, another account gets 403, dashboard and course page). Also: literal ORDER-007/008/009 tests, CHK-FAIL-005 `test.fixme` (R-CK-5), USD purchase mock, parsePrice and USD coupon unit tests, and activity-log cleanup in `checkout-real-db.spec.ts` (40 leftover "New Free Enrollment" rows for edu were removed). Coverage: PRD 04 106/114, PRD 05 66/71.
- Finding: the server floors a paid order at 1 unit, so a USD price below $1 after a coupon (e.g. 20% off the $1 fixture = $0.80) is charged as $1.00 while the UI shows $0.80. Real courses are priced well above $1, so this only bites on very low prices; recorded, not ticketed.
- Not automated: Firefox/WebKit smoke (CHK-XB-004/005, FRE-MOB-006/007), receipt/welcome e-mail count (CHK-IDEM-004, CHK-POST-010: need the inbox), order timeout (CHK-ORDER-012), return-after-sign-in (CHK-ENTRY-008), two-tab paid attempt (CHK-IDEM-007), enrolled state behind the modal without reload (FRE-POS-006, known gap), admin views (FRE-POS-008, FRE-E2E-008: PRD 08).

## 2026-10-30 (PRD 02 remaining cases)

- PRD 02: new `tests/ui/public/conversion-journeys.spec.ts` (CTA state context, course-detail conversion, logged-in navigation, share-link redirects, end-to-end journeys). Payments and enrolment are mocked in the browser, nothing is written. Coverage 95 → 160 of 161 (PUB-A11Y-010 is a `test.fixme`, SCP-32).
- 13 cases (PUB-NAV-001..004, PUB-MOB-004..007, PUB-INFO-001..005) were already automated but hidden from the coverage script by loop-generated titles; rewrote them with literal ids, same assertions.
- Workbook mapping: "paid course C1" and "free course C2" are the QA fixture (₹10 / $1) and the same page after QA100 (coupons need sign-in, so the free journey runs as a signed-in account). Real courses are all closed, so their CTA is View Open Cohorts / You are Enrolled.
- Several workbook rows have the same id on two sheets (PUB-E2E-001..008); one test carries each id, covering both rows.
- Full `tests/ui/public` run: 97 passed, 5 failed. Three are the known defects PUB-LAND-006, PUB-MOB-015, PUB-A11Y-011 (kept failing on purpose, already logged above). The other two were a click before hydration in my new tests; fixed by waiting for network idle, both pass.

## 2026-10-30 (PRD 06 remaining cases)

- PRD 06: new `tests/ui/dashboard/dashboard-stats-journeys.spec.ts`: streak (first visit, next day, gap, same-day reload), Total XP from progress rows, five-row leaderboard order and medals (QA rows `qa_lb_*`, removed afterwards), unknown-slug enrolment, admin list, free and paid enrolment appearing on the dashboard, a second purchase (bazar), lobby link in a new tab, sign-out, recovery after a failed load, session ended mid-page, visitor-to-learner. Edu's stats row and every enrolment/progress row are restored after each test.
- QA fixture course now has a `liveLink` (only when `NEXT_PUBLIC_QA_FIXTURES=1`) so DSH-LOB-006/007 can run. Real courses unchanged.
- Firefox/WebKit smoke (DSH-MOB-007/008): the cards/lobby smoke plus the CARD and visitor cases pass on both. WebKit first failed in the test helpers (Clerk's own navigation interrupted `goto`); `signInAs` and `openDashboard` now retry that one goto. Chromium unaffected.
- DSH-RES-004 is `test.fixme`: every course has a syllabus PDF, so a course without one cannot be set up without changing course data.
- Dashboard folder on Chromium: 47 passed. Coverage PRD 06: 82 of 82 cases accounted for (81 automated, 1 blocked).
- `tests/README.md` list of specs that share the `edu` account now has five files.

## 2026-10-30 (PRD 07 remaining cases)

- PRD 07: 22 remaining cases added. `learning-git-lab.spec.ts` (bazar): Materials tab and link, AI reply cleared on lesson change, simulator fresh after switching lessons, Firefox/WebKit smoke, YouTube + GitHub outage. `learning-python-writes.spec.ts` (mavish, new nested describe): document lesson Mark as Read, multi-step assignment, reference solution runs, autocomplete, empty submit, video/Monaco failure, session ended mid-lesson, phone lab, watch-complete-reload-XP, stuck-then-helped. `learning-exam.spec.ts`: locked advanced lesson opens after a (seeded) pass. `openCourse` now takes `github` (custom assignment text or `fail`).
- Defects confirmed by a probe and kept as `test.fixme`: `LRN-PY-012` View Solution is shown before the learner has submitted (the PRD expects it only after); `LRN-PY-016` Esc does not close the solution window (same area as SCP-32); `LRN-GIT-010` the Git lab has no Reset control. No tickets created yet.
- Observed, not asserted: `LRN-PY-019` an empty editor can be submitted (no empty check in `submitAssignment`); the test only requires feedback and no crash.
- `LRN-MOB-002` (phone lab, SCP-34) and `LRN-E2E-004` pass now. Firefox and WebKit smoke (`LRN-MOB-006/007`) pass.
- Coverage script now reports PRD 07 (104 of 107, 3 blocked) and PRD 08 (0 of 83). Note: cases whose `test.fixme(true, ...)` sits inside the test body (LRN-EXT-001, LRN-PY-010, LRN-TAB-011) still count as automated because the script only sees a fixme on the title line.
- `tests/ui/learning` on Chromium: 63 passed, 6 skipped (fixme), 0 failed.

## 2026-10-30 (Jira round and PRD 08)

- Logged defects found by the automation: SCP-50 (Buy Now enabled while the Razorpay window is open), SCP-51 (paid orders floored at 1 unit), SCP-52 (10 px sideways scroll after a 100% coupon on a phone), SCP-53 (coupon codes in the public JavaScript, no expiry), SCP-54 (View Solution before submitting), SCP-55 (no Git lab Reset), SCP-56 (empty Python submission accepted). Comment added to SCP-32 (Esc does not close the solution window). The related `test.fixme` reasons now name the tickets.
- PRD 08 (admin portal): new `tests/ui/admin/admin-readonly.spec.ts` (access, KPI cards, tab headers, rows, CRM fallbacks, code modal, empty states, failures, form validation, phone and keyboard; table data is answered locally so no row is written) and `admin-enroll-writes.spec.ts` (manual enrolment through the form, real rows and ordering, free and paid enrolments seen in the admin tables; edu is the target and everything is removed afterwards). New helper `tests/support/admin.ts`.
- Coverage PRD 08: 83 cases, 81 automated, 2 `test.fixme`. `ADM-GATE-011` (mixed-case admin email: no such account) and `ADM-RSL-007` (the public Supabase key can read `user_enrollments`, `assignment_progress` and `user_stats`; confirmed by a direct query: all three returned rows, known gap SCP-39).
- Firefox/WebKit smoke for the portal passes. `ADM-GATE-005` (no uncaught errors) skips WebKit, where Clerk's development script chunk from clerk.accounts.dev is blocked on every page.
- `tests/ui/admin` on Chromium: 43 passed, 2 skipped (fixme). The new writes spec is added to the edu shared-account list in `tests/README.md`.

## 2026-10-30 (PRD 04/05 leftovers, second pass)

- Jira: SCP-57 (no testimonials on the homepage), SCP-58 (icon-only controls without a name), SCP-59 (admin page email check is case-sensitive), SCP-60 (streak uses the UTC date). Comment on SCP-36: on a 390 px phone the floating WhatsApp button covers the coupon Apply button, which makes `CDP-UX-004`/`CHK-XB-001` and `CDP-E2E-010`/`CHK-XB-002` fail (the click is intercepted).
- PRD 04/05: made hidden ids visible to the coverage script (`CHK-ORDER-007/008/009`); added `CHK-ENTRY-008` (sign in from the course page and stay on it), `CHK-FAIL-008` (refresh while processing), `CHK-IDEM-007` (stale second tab, one enrolment), Firefox/WebKit ids on the paid and free happy-path tests (`CHK-XB-004/005`, `FRE-MOB-006/007`: pass on both), `FRE-POS-008`/`FRE-E2E-008` on the admin free-enrolment test (row, coupon, activity entry).
- Open and recorded as `test.fixme`: `CHK-ORDER-012` (no timeout exists: a request that never answers leaves the button on Processing...), `FRE-POS-006` (page behind the modal is not marked enrolled until reload, SCP-42), `CHK-IDEM-004` and `CHK-POST-010` (counting the welcome email needs read access to the owner's mailbox, which the suite does not have).
- Coverage: PRD 04 111 of 114 (3 blocked), PRD 05 70 of 71 (1 blocked).
- Known failing on purpose in `tests/ui/discovery`: catalog cards `CDP-003/005/008/009` and `CDP-CUR-003` (no instructor, rating, currency control or preview), `FRE-IDEM-004` (6 concurrent free enrolments make 6 rows, SCP-44) and the two phone tests above.

## 2026-10-30 (API, database and performance PRDs 09 to 15)

- Jira: SCP-57 to SCP-73 for the earlier UI findings and the API findings (SCP-61..65 catalog and phone, SCP-66 verify-payment 500, SCP-67/68 webhook retry and missing e-mail list, SCP-69 no rate limit on send-email, SCP-70 public AI tutor, SCP-71/72 certificate route, SCP-73 track-time inflation), SCP-74 to SCP-76 database access with the public key (Highest/High), SCP-77 dashboard request order. Comments on SCP-36, SCP-44 (race also on enroll-free, admin/enroll and verify-payment, with duplicate e-mails) and SCP-35 (the contact form fails because GMAIL_USER and GMAIL_APP_PASSWORD are empty in the environment).
- PRD 09 Payment APIs: 41 cases, `tests/api/payment-apis.spec.ts`; real Razorpay test orders. Known failures: SIG-008 (500 for an unknown order), RBT-001 (parallel verification: three rows, SCP-44).
- PRD 10 Enrollment APIs: 28 cases, `tests/api/enrollment-apis.spec.ts`. Known failures: FRE-015 and ADM-011 (parallel grants, SCP-44).
- PRD 11 Clerk webhook and user lookup: 26 cases, `tests/api/clerk-apis.spec.ts`; webhook messages are signed with `svix` and only events that cannot send e-mail are used. Known failures: WHK-008 (retry logs twice, SCP-67), WHK-009 (500 without email_addresses, SCP-68).
- PRD 12 Email API: 13 cases, `tests/api/email-api.spec.ts`. Never sends mail unless `E2E_SEND_REAL_EMAIL=1`. Known failure: ABU-001 (no rate limit, SCP-69). A real send returned 500 locally because the Gmail variables are empty.
- PRD 13 AI tutor, certificate, track-time, XP: 19 cases, `tests/api/learning-apis.spec.ts`. Known failures: TUT-007 (public, SCP-70), CRT-004 (Japanese name 500, SCP-72), CRT-005 (any name, SCP-71), TRK-004 (ten parallel pings, SCP-73).
- PRD 14 Database integrity: 28 cases, `tests/db/db-integrity.spec.ts` (service role for assertions, public anon key for the access cases). Known failures: SCH-006 (no `video_likes`, SCP-49), CON-005 (no unique enrolment, SCP-44), ACC-001..008 (the public key can write enrolments, the admin log, other learners' points and comments, and read e-mails and code: SCP-74, SCP-75, SCP-76). The hardening runbook has not been applied to the QA project; production must be checked.
- PRD 15 Performance: 20 cases, `tests/perf/perf-budgets.spec.ts`; budgets scale with `PERF_SCALE`; baseline numbers are in the PRD. 18 pass on the dev server; sustained load and 1000+ users are open.
- Tooling: `scripts/workbooks/build_workbook.py` builds workbooks and CSVs for `prd09` to `prd15`; `scripts/case-coverage.mjs` reads the API, DB and performance ids; `tests/support/api.ts` gives signed-in API sessions (it sets a browser User-Agent on purpose, because a file-level `test.use({ userAgent })` would otherwise be inherited and Clerk answers 401). `tests/README.md` lists `payment-apis` and `enrollment-apis` among the specs that share the `edu` account.
- Full `tests/api` run in one worker: 93 passed, 12 failed, 7 skipped. Ten failures are the known defects above; two (PAYA-BND-001, AIA-XP-002) were network timeouts during a 29-minute run and pass alone.

## 2026-10-31 (first full automation run)

- Full suite, Chromium, 1 worker, 2 retries: 714 tests, 643 passed, 1 flaky, 31 failed on every attempt, 39 skipped, 1.4 h. Status page: [runs/2026-10-31.md](runs/2026-10-31.md); history index: [runs/README.md](runs/README.md). Generated by the new `scripts/run-status.py` from the Playwright JSON report.
- All 31 failures map to existing tickets (SCP-36, 44, 49, 57, 58, 61 to 64, 66 to 76), so no new bug was created. Two titles did not carry their ticket (`FRE-IDEM-004` now SCP-44, `PUB-MOB-015` now SCP-36).
- Flaky: `LRN-PY-017` (autocomplete), passed on the third attempt.
- Jira: created SCP-78 "[QA] Weekly regression run log" (story under epic SCP-3) as the standing home for run history, and SCP-79 "Regression run 2026-10-31" (sub-task, Done) linked to the 21 bugs behind the failures. One sub-task per weekly run from now on.
- Jira: every story under SCP-3 now carries an "Automation status update (2026-10-31)" comment (cases, run result of SCP-79, linked defects); stories were linked ("Relates") to the bugs behind their failing tests; the 13 API, DB and performance stories that now have automation (SCP-12 to SCP-20, SCP-23 to SCP-26) moved to In Progress. SCP-11 and SCP-22 stay To Do with a note on the gap.

## 2026-10-31 (production-build performance and database policy inventory)

- PRD 15: built the app into its own folder (`NEXT_DIST_DIR=.next-prod`, `.next-prod` is git-ignored) and served it on port 3101, so the dev server on port 3000 was untouched. Added `tests/perf/perf-production.spec.ts` (15 cases: cache headers, compression, JavaScript and image size, TTFB, layout shift, failed requests, slow-phone runs with CPU 4x and slow 4G, sign-in time, prerendering), the k6 script `tests/perf/k6/browse-checkout.js` (not run: k6 is not installed) and PRD 15 section 4.1 with the measurements. PRD 15 now has 35 cases.
- Production build results: fast on one machine (TTFB 12 to 18 ms, 180 KB JavaScript on public pages, slow-phone LCP under 1 s). Findings: SCP-77 (dashboard 3.9 s, four requests in a row), SCP-80 (every page is dynamic and `no-store`, so nothing is prerendered or cacheable), SCP-81 (admin user directory sent without `Cache-Control: no-store`). The unscaled AI-tutor budget (the mock waits 1.2 s on purpose) and the Clerk dev-instance 401 on the first document request were test fixes, not product findings.
- PRD 14: added a 16-case manual policy inventory (`DBI-POL-001` to `016`, SQL in the workbook; PRD 14 is now 44 cases). `DBI-POL-011` is automated: the service-role key is not in the production browser bundle (passed). The other 15 are `test.fixme` placeholders so they appear as manual in the coverage report; the owner runs them in the Supabase SQL editor on QA and then production (read-only).

## 2026-10-31 (policy inventory tooling)

- No SQL access to the QA project exists from this machine (no connection string or management token; the REST API cannot read policies), so the policy inventory is run by the owner: added `docs/testing/sql/policy-inventory.sql` (read-only, one result table for DBI-POL-001 to 010 and 013) and `scripts/policy-check.py` (grades the exported CSV per case: PASS, FAIL or REVIEW with evidence; tested on a synthetic export). The SQL itself could not be executed here, so a first run may need a small fix.

## 2026-10-31 (policy inventory run on QA)

- The owner ran `docs/testing/sql/policy-inventory.sql` on the QA project; export stored in `docs/testing/sql/results/policy-QA-2026-10-31.csv`, graded by `scripts/policy-check.py` into `docs/testing/runs/policy-QA-2026-10-31.md`; summary in PRD 14 section 6.2.
- Pass: RLS on for all 10 tables (POL-001), no public functions or views (006), no Realtime or Storage exposure (009, 010), extensions (013). Fail: seven tables carry the policy "Allow public read/write" (ALL, public, true) and `anon`/`authenticated` hold DELETE, INSERT, UPDATE, TRUNCATE, TRIGGER, REFERENCES on every table (002, 003, 005); no unique (user_id, course_slug) on `user_enrollments` and missing indexes (004). Review: three unused `cms_` tables readable by anyone, `cms_coupons` holds LAUNCH500 and QA_TEST_100 (007); no orphan rows (008).
- Jira: SCP-82 (root cause: public read/write policies and DELETE/TRUNCATE grants, Highest), SCP-83 (missing indexes), SCP-84 (cms_ tables readable); comments and links on SCP-74, 75, 76 and SCP-17 to SCP-21.
- Added `docs/testing/sql/hardening-proposal.sql` (reviewed fix script, NOT run): steps 1 and 2 are safe now; step 4 needs code changes first.
- Still manual: POL-012 (backups and restore test), POL-014 (re-test after the fix), POL-015 (run the same script on production and compare), POL-016 (delete one learner's data).

## 2026-11-01 (re-test after the database fix, steps 1 and 2)

- The owner applied steps 1 and 2 of `docs/testing/sql/hardening-proposal.sql` to QA. Probe with the public key: insert on `user_enrollments` is refused (42501), delete affects 0 rows, reads still work; the service role gets 23505 on a duplicate.
- Re-run of 263 tests (database, enrolment and payment APIs, checkout, free enrollment, dashboard, admin, access control): 224 passed, 13 failed after one retry, 26 skipped. `DBI-CON-005`, `DBI-ACC-001` and `DBI-ACC-002` now pass; no other spec broke. Still failing as expected: `DBI-ACC-003` to `008`, `DBI-SCH-006`, `PAYA-SIG-008`.
- Side effect found: the four parallel-call tests (`ENRA-FRE-015`, `ENRA-ADM-011`, `PAYA-RBT-001`, `FRE-IDEM-004`) now fail because the losing request answers 500 (unique violation not handled in `lib/enrollments.ts`) instead of creating a duplicate row. Recorded on SCP-44. Test timeout of the admin write spec raised to 90 s (`ADM-ENR-019` timed out at 30 s on a slow network and passes alone).

## 2026-11-01

- Added `tests/api/learner-apis.spec.ts` (LRNA-*, 9 cases) for the new `/api/learning/*` routes (SCP-74 to SCP-76, step 4 of the database lock). The progress, exam, comment, like and submission specs now mock `/api/learning/*` instead of the Supabase REST calls (`LRN-PLY-010`).
- Added `docs/testing/sql/qa-schema-gap.sql`: the QA project has no `video_likes` table (production has), so `LRNA-SOC-002` skips there until it is created.

## 2026-11-01 (admin data route)

- Added `tests/api/admin-data-api.spec.ts` (ADMD-DATA-001 to 003) for `GET /api/admin/dashboard-data` (SCP-74 to SCP-76, PR 2 of 3). `mockTable` in `tests/support/admin.ts` now overrides one list of that route instead of one Supabase REST call; `ADM-GATE-002` also checks the new route refuses a learner.

## 2026-11-01 (database lock)

- Added `docs/testing/sql/step4-lock-learner-tables.sql` with its rollback (SCP-74 to SCP-76, PR 3 of 3). Not run: it waits for PRs 1 and 2 to be deployed. `DBI-ACC-004` to `DBI-ACC-008` already assert the locked state and are the acceptance tests on QA.

## 2026-11-02

- Restored the lesson Like button on the course page (removed on 2026-06-06 in `cd5dccd`); `LRN-TAB-011` is automated (was a `test.fixme`, SCP-49). It skips on a project without the `video_likes` table.

## 2026-11-02 (enrolments route)

- Added `GET /api/learning/enrollments` (the learner's own course slugs, service role) and `tests/api/enrollments-api.spec.ts` (`LRNA-ENR-001`, `LRNA-ENR-002`). The dashboard, lesson page, live lobby and checkout card now call it, and the share page reads with the service role, so no browser code reads `user_enrollments` any more (SCP-75).
- Added `docs/testing/sql/step5-lock-user-enrollments.sql`: drops the public read policy and revokes anon access. Not run yet: it waits for this code to be deployed. After it runs, `DBI-ACC-003` passes.

## 2026-11-02 (missing service-role key on production)

- After the production lock the dashboard, admin page and enrolment routes returned empty data because `SUPABASE_SERVICE_ROLE_KEY` was not set in Vercel and `lib/supabaseAdmin.ts` silently fell back to the public key. The owner added the key and redeployed. `supabaseAdmin` now logs an error at start-up and fails with a clear message on first use when the key is missing; it no longer falls back.
- Automated run on QA (tests/db, tests/api): 130 passed, 16 failed, 22 skipped. The failures are the known ticketed defects (SCP-66 to SCP-73), the free-coupon cases that need `NEXT_PUBLIC_QA_FREE_COUPON_USERS`, and `DBI-ACC-003`, which passes once step 5 runs on QA.

## 2026-11-02 (production lock verified)

- Production inventory after steps 4 and 5 graded: no policies and no anon/authenticated grants on all 9 tables ([run page](runs/policy-PROD-locked-2026-11-02.md), PRD 14 §6.5). SCP-74 to SCP-76 can close.

## 2026-11-02 (QA step 5 verified)

- Owner ran `step5-lock-user-enrollments.sql` on QA, then `tests/db`: 27 passed, 15 skipped (manual SQL cases), 0 failed. `DBI-ACC-003` now passes, so the public key can no longer read `user_enrollments`. SCP-75 is closed on QA and production.

## 2026-11-02 (POL-016 delete one learner's data, QA)

- Owner deleted one QA test learner's rows from the learner tables and `user_enrollments` in one transaction. `user_stats` went from 4 to 3 rows, so exactly one learner was removed and the other three were untouched. The per-table counts of 0 after the delete were not sent, so the result is owner-reported. Production was not used (no backups on the current plan). DBI-POL-012 (backups) is not available on the free plan.

## 2026-11-02 (server-side exam grading)

- New `POST /api/learning/exam-grade`: the server runs the learner's code and the course grader in Pyodide inside a worker thread (empty environment, no `fetch`/`process`/`require`, 20 s compute limit, 64 KB report), counts the attempt before grading and records the result. The browser sends code and the answers it recorded for `input()` (any number, in order), never a score. `POST /api/learning/exam-result` now answers 410.
- The grader moved from `data/learning-content.ts` (sent to every browser) to `lib/examGraders.ts` (server only). The Run button no longer shows the grader's verdict for the exam lesson; only Submit Exam grades.
- Tests: `tests/api/exam-grading-api.spec.ts` (`LRNA-EXG-001` to `010`: forged score refused, fail/pass, own `EXAM_SCORE` line ignored, attempt cap, three `input()` calls, too few answers, infinite loop 408, secrets and network blocked, course without exam 404); `LRNA-EXM-001` replaced; validation cases in `learner-apis.spec.ts` moved to the grade route. With the new tests: 30 passed (grading spec, learner API spec, `learning-exam.spec.ts` browser flow).
- Open before production: measure cold start and memory on a Vercel preview. A production build traces the Pyodide files and the worker into the route.

## 2026-11-03 (PRD 16 security baseline)

- Added PRD 16 (`docs/testing/prd/16-security.md`), 22 cases (`prd16-security.csv`), `tests/api/security-baseline.spec.ts` (12 tests) and `tests/ui/learning/learning-xss.spec.ts`. First run: 7 passed, 6 failed on purpose (`SEC-HDR-001` to `006`: no CSP, no clickjacking protection, no nosniff, no Referrer-Policy, no Permissions-Policy, `X-Powered-By` announced). `npm audit --omit=dev` reports 24 advisories (2 critical: `next`, `dompurify`). Q&A text, share links, exposed files, error leaks and the visitor sweep over all API routes pass.
- Fix: `next.config.mjs` now sends `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy`, and a `Content-Security-Policy-Report-Only`; `X-Powered-By` is off. All 12 `security-baseline` tests pass locally. `SEC-HDR-001` accepts report-only until the CSP is enforced. Open: verify on a Vercel preview that Clerk sign-in, Razorpay checkout, YouTube and the lab show no CSP console violations, then enforce.
- Jira: SCP-86 (security headers, fix in review) and SCP-87 (vulnerable dependencies, plan needed) under SCP-2.
- 2026-11-03 SCP-70: `/api/ai-tutor` now needs sign-in (removed from the public routes in `middleware.ts`, plus a check in the route). AIA-TUT-001 to 006 and PRF-API-001 now run as a signed-in learner; AIA-TUT-007 passes; SEC-AUTH-001 treats the route as protected.
- 2026-11-03 SCP-66: `verify-payment` answers 404 "Order not found" when Razorpay does not know the order (was 500). PAYA-SIG-008 passes. In the same run PAYA-AMT-004 (SCP-51, open) and PAYA-VAL-007 (needs `NEXT_PUBLIC_QA_FREE_COUPON_USERS`) fail as before.
- 2026-11-03 SCP-67, SCP-68: the Clerk webhook logs and announces a signup once (a retried delivery is acknowledged with 200 and does nothing), and a `user.created` without `email_addresses` is handled. CLKA-WHK-008 and 009 pass; clerk-apis.spec 17 passed, 1 skipped (manual WHK-011). Check-then-insert is not atomic: a unique key on the log would be needed for two simultaneous deliveries.
- 2026-11-03 SCP-72: `generate-certificate` answers 400 for a name over 60 characters, a course title over 100, or text outside Latin-1 (the built-in PDF fonts cannot draw it); it was 500. AIA-CRT-004 passes. AIA-CRT-005 (SCP-71) still fails: it needs a rule for what "finished the course" means.
- 2026-11-03 SCP-71: certificate rule decided by the owner: at least 80% of the tasks done and the final exam passed. `generate-certificate` now takes `{courseSlug}`, uses the Clerk name and the catalogue title and answers 403 when not eligible (admin exempt); the Certificate button follows the same rule. AIA-CRT-001..005 pass, learning-exam and learning-readonly UI specs pass (24 passed). This branch is stacked on SCP-72.
- 2026-11-03 SCP-69, SCP-73: rate limits kept in Supabase (`rate_limits` table and `rate_limit_hit()` function, `docs/testing/sql/step6-rate-limits.sql`, NOT run yet). `send-email`: 5 requests per 10 minutes per IP and 200 a day overall, then 429 with Retry-After. `track-time`: one accepted ping per 55 seconds per learner, then 429. Fails open (and logs) if the counter is unreachable. EMLA-ABU-001 and AIA-TRK-004 skip until the SQL has run on the QA project.
- 2026-11-03 Batch run on `fix/security-bug-batch` (SCP-66, 67, 68, 69, 70, 71, 72, 73 together): tests/api 128 passed, 7 failed, 12 skipped. The 7 failures are the free-coupon cases that need `NEXT_PUBLIC_QA_FREE_COUPON_USERS` (ENRA-FRE-006/008/011/012/015, PAYA-VAL-007) and PAYA-AMT-004 (SCP-51, open). The two limit tests (EMLA-ABU-001, AIA-TRK-004) skip until step6-rate-limits.sql has run on QA.
- 2026-11-03 After `step6-rate-limits.sql` ran on QA and production: with `NEXT_PUBLIC_QA_FREE_COUPON_USERS` set to the edu and mavish ids, tests/api enrollment, payment, email and learning specs: 67 passed, 0 failed (EMLA-ABU-001 passes against the real counter; ENRA-FRE-*, PAYA-VAL-007 and PAYA-AMT-004 pass). UI specs that use QA100 or the admin table: 169 passed, 3 failed in one 28-minute run (ADM-ENR-007, ADM-E2E-006, ADM-ENR-015, shared accounts) and all 11 admin-enroll and track-time cases passed when re-run alone. AIA-TRK-004 now creates its own stats row, so it no longer skips. The id first given for the coupon list was the bazar account, which the tests need as the account that is NOT allowed.
- 2026-11-04 SCP-59: the admin page uses `isAdminEmail()` (trim, lower case) like the server. SCP-60: the daily streak uses the learner's own calendar day (the page sends its time zone to `/api/learning/stats`; missing or unknown falls back to UTC), logic in `lib/streakDay.ts` with 5 unit cases (STK-DAY-001..005). Run: unit, dashboard stats, learner APIs, admin read-only and access-control specs: 105 passed, 3 skipped. New ticket SCP-88 (exam grader can be passed by printing the expected words). SCP-51 re-checked: still open.
- 2026-11-04 `course-cta-update-3` merged with current main on `integrate/course-cta-update-3` (test branch): 2 conflicts resolved (courses page filter, enrolments insert); fixture course made single-price; tests updated for planId in order notes, the listed flag and two View Open Cohorts links. API specs: payment and enrollment 73 passed. UI discovery and public specs: remaining failures are the documented open-defect cases (SCP-57, 58, 61, 62, 63, 36).
- 2026-11-04 Admin API phase 1, slice 1 (SCP-89): `lib/adminApi/*` core, `step7-admin-api-tables.sql` (not run), 9 unit cases (AAPI-VAL, AAPI-CPN-001..003, AAPI-COH-004, AAPI-AUTH-004..006, AAPI-AUD-001) pass. `/api/admin/v1(.*)` added to the public route list of the middleware: every route authorises itself, so API keys work without a Clerk session.
- 2026-11-04 Admin API v1 phase 1 (SCP-89): courses, cohorts, coupons (open for all, selected students, one-time), learners picker, audit, API keys, OpenAPI at `/api/admin/v1/openapi.json` and `/admin/api-docs`, write rate limit, one-time-code redemption library. PRD 17 has 47 cases; manual guide in `docs/testing/admin-api-manual-guide.md`. Found while testing: the cohort read returned the private links (fixed at the source) and the admin check called Clerk on every request (now cached 60 s).
- 2026-11-06 PRD 08 (SCP-89 phase 4f): the classic admin page was retired (`/admin` redirects to the admin portal). `admin-readonly.spec.ts` keeps only the access checks (ADM-GATE-001 rewritten, 002, 003, 006 to 010); `admin-enroll-writes.spec.ts` keeps only the two real-enrolment cases (E2E-003, 004), rewritten against the Enrolments screen; every other automated case was retired with a mapping to its replacement in PRD 08 section 12; `tests/support/admin.ts` removed; PRF-UIX-002 set to fixme and PRF-PGE-007 retargeted. Open gap: phone and keyboard cases for the portal screens.
- 2026-11-06 PRD 01 specs that opened the classic page (AUTH-ADMIN-004 to 006, 014 to 016, AUTH-UI-004, AUTH-MATRIX-016, AUTH-E2E-006/007) now assert the admin portal: `expectAdminPage` follows the `/admin` redirect to the Overview; the admin-controls case uses the Grant access form on `/admin/enrolments`; markers changed from 'Admin Command Center' to 'Switch to learner portal'. Helpers: `signOutViaClerk` waits for Clerk to load, `expectDeniedForVisitor` retries a navigation that Clerk's sign-out redirect aborts.
- 2026-11-06 PRD 21 added (phase 5, the learner portal reads the database): slice 5a catalog behind `PORTAL_CATALOG` with unit tests `CAT-UNIT-*` and UI tests `CAT-UI-*` (run on a server started with the flag); the existing public, discovery, sales-funnel and smoke suites are run with the flag on `files` and `database`.
- 2026-11-06 PRD 21 section 3 (phase 5b): `PORTAL_LEARNING` flag; learner routes `content`, `links` and `my-courses`; unit `CAT-UNIT-LES-001`, API `LRN5B-*` and `LRN5B-DB-*`, bundle `LRN5B-BND-*`; learner suites run on the fixture server with the flags on `files` and `database`.
- 2026-11-06 PRD 21 section 4 (phase 5c): `PORTAL_ENGAGEMENT` flag; `/api/banners`, `/api/learning/notifications` and `/read`; bell moved to `components/NotificationBell`; saved e-mail templates replace today's mails only when saved (owner decision); unit `ENG-UNIT-*`, API `ENG-FILES-*` and `ENG-DB-*`, UI `ENG-UI-*`; the existing suites are run with the flags on `files` and `database`.
- 2026-11-06 PRD 21 section 5 (phase 5d, built on `integrate/course-cta-update-3` merged with the phase 4 and 5 work): `PORTAL_COUPONS` flag; `lib/catalog/commerce.ts`, `couponRules.ts`, `POST /api/coupons/check`; one-time codes held, spent and released; plan cards follow the price source; unit `PCP-UNIT-*`, API `PCP-DB-*`, UI `PCP-UI-*`; the payment, enrolment, learner, discovery, public, sales-funnel and smoke suites run with the flags on `files` and `database`.
- 2026-11-07 Phase 6a (SCP-89): deleted `GET /api/get-all-users`, `POST /api/get-clerk-users`, `GET /api/admin/dashboard-data` and `POST /api/admin/enroll`; `tests/api/admin-data-api.spec.ts` removed, the user-route block of `clerk-apis.spec.ts` and the `admin/enroll` block of `enrollment-apis.spec.ts` retired with a mapping (PRD 10 section 13, PRD 11, PRD 08 section 13); `enrollments-api.spec.ts` reads the table instead of `dashboard-data`; perf checks retargeted to `/api/admin/v1/learners`; new `tests/api/legacy-routes-gone.spec.ts` (`GONE-001` to `004`). Phase 6b: `tests/ui/admin/admin-phone-keyboard.spec.ts` (`ADMUI-MOB-001` to `003`, `ADMUI-KEY-001`, `002`). Phase 6c: `scripts/cutover-check.mjs`, `scripts/cutover-rules.mjs` (`CUT-UNIT-001` to `006`), `docs/architecture/cutover-runbook.md`. Run: the touched specs 87 passed, 4 skipped (before `GONE-002` was corrected), then the new specs 9 passed.
- 2026-11-07 Phase 5d matrix: all flags `files` 300 passed, 18 skipped, 9 failed (8 known SCP-36/57/58/61/62/63 plus `SEC-AUTH-001`, fixed by adding the intentionally public `/api/banners` to the test's list); all four flags `database`: after fixing the coupon mode choice and wording (a course priced from the portal asks the server, a fallback behaves like `files`) and caching the empty-portal check, the failing specs re-run 140 passed, 5 known failures (SCP-61/62/63) and the paid-order timing case now passes; `portal-coupons-db`, `portal-coupons` UI, `checkout-real-flows` and `security-baseline` 34 passed, 2 skipped.
- 2026-11-07 PRD 21 section 6 (slice 5e): admin-only learner preview `/preview/courses` (draft, published, archived cohorts; archived hidden unless chosen; read-only), shared `CourseGrid` and `CourseSalesView` components used by the public pages too; unit `PRV-UNIT-*`, UI `PRV-UI-*` (7 passed with the flags on `files` and on `database`); `ADMUI-UNIT-NAV-001` updated for the "Learner preview" sidebar entry.
- 2026-11-13 SCP-87 dependency upgrades (stages 1 to 6, PRs #86 to #91): full runs of stage 4, 6 and 5 recorded in `runs/2026-11-10.md`, `2026-11-12.md`, `2026-11-13.md`. Test changes: `PRV-UI-005` (`inert` is a boolean under React 19), `LRN-PY-008` (exact Next button locator), `signOutThroughUi` accepts Clerk 7's button, `submitUnknownAccount` checks the visible field error, `LRN-EXM-011` aborts any script chunk after the click (Turbopack hashes chunk names). Bug found by `SCP-29`: the middleware API matcher caught the page `/api-docs`, fixed in `middleware.ts`.
- 2026-11-13 CI (PR #92): workflow pinned to `ubuntu-24.04` and Node 24; the PR smoke run passes again.
- 2026-11-13 SCP-87 follow-up: `middleware.ts` renamed to `proxy.ts` (Next 16), public/API path rules extracted to `lib/routeAccess.ts` with unit tests `RTE-UNIT-001` to `005` (`tests/unit/route-access.spec.ts`); a prefix now stops at a path segment (`/coursesfoo` is no longer public). Auth gate specs re-run: 50 passed.
- 2026-11-13 SCP-104: `PRF-API-004` posts `{courseSlug}` (the SCP-71 contract) with the admin session, which is exempt from the 80% and exam rule, and prints the statuses when it fails.
- 2026-11-13 SCP-103: `PRF-LOD-003` accepts 400 or 429 for the refused send-email burst (the per-IP rate limit answers 429 after 5 requests); a 5xx or a slow answer still fails it.
- 2026-11-13 SCP-102: `DBI-SCH-002` accepts the optional `user_enrollments.plan_id` column; `docs/DATABASE.md` now lists the columns of `user_enrollments` (user_email, user_name, coupon_used, plan_id).
- 2026-11-14 — PRD 20 §6: curriculum editor parity with `data/learning-content.ts` — `ADMUI-UNIT-CUR-009..012`, `ADMUI-CUR-009..012`; `ADMUI-CUR-003` and `006` follow the new labels (Assignment file; Locked until the exam is passed). Found while checking: the git lab form had no solution field, so saving a git lesson dropped `solutionUrl` (fixed, covered by `ADMUI-UNIT-CUR-009` and `ADMUI-CUR-010`).
- 2026-11-14 PRD 18/20: exam switch (rule R6 amended) — `PUT /curriculum/{cohort}/exam`, `AAPI-UNIT-EXM-001..009`, `AAPI-EXM-001..007`, `ADMUI-UNIT-CUR-013`, `ADMUI-CUR-013..015`; optional-exam certificate rule `AIA-CRT-006` (a course without an exam gave no certificate at all before) — owner request: mark the exam in the portal, exam optional, required for the certificate when present.
- 2026-11-14 SCP-105: `tests/ui/sales-funnel.spec.ts` follows the recorded-courses decisions — an unlisted cohort's sales page is "not found" for a visitor (CAC-UI-001..006 cover learners and admins), and a closed recorded course says "Opens Soon" on its plan buttons. The PR smoke check had been red since PR #99 merged (its own smoke run failed; every push run on main was cancelled by concurrency, so main never showed it).
- 2026-11-13 — PRD 18: catalog import (`POST /import/catalog`) and cohort `format`; `AAPI-UNIT-CAT-001..010`, `AAPI-IMP-004..007` — existing courses appear in the admin portal so videos can be added there. A QA run found that a second import said "differs" (keys set to undefined vanish in JSON); fixed in the planner and covered by `AAPI-UNIT-CAT-010`.
- 2026-11-13 — `courseLayout` helper in `tests/support/learning.ts`; `AIA-CRT-005` and `LRN-EXM-009` count tasks on the source in use — with `PORTAL_LEARNING=database` the imported python-beginners has one assignment fewer (a dropped junk entry), which moved the 80% boundary. Learner suites with the flag `database` and `files` both pass for these (lab cases `LRN-PY-008/014/017` flake under load and pass alone).

## 2026-11-14 (catalog import screen)

- Added `ADMUI-UNIT-CUR-014` and `ADMUI-CUR-016` for the "Courses and cohorts from the data files" panel on `/admin/curriculum` — the owner needs to run the catalog import on production without an API request.

## 2026-11-16 (exam library, step 1)

- Added `AAPI-UNIT-EXL-001..007`, `ADMUI-UNIT-CUR-015`, `AAPI-EXM-008/009`, `ADMUI-CUR-017`; updated `AAPI-UNIT-EXM-008`, `AAPI-EXM-001/002`, `ADMUI-CUR-015` — a course picks an exam from the library (SCP-111), so "a course without a grader" no longer exists.

## 2026-11-17 (exam library, step 2)

- Added `AAPI-UNIT-EXL-008..011`, `ADMUI-UNIT-CUR-016`, `AAPI-EXM-010/011`, `ADMUI-CUR-018`; updated `AAPI-UNIT-EXM-002/004/007`, `ADMUI-UNIT-CUR-013/015`, `AAPI-EXM-002/003/004/008`, `ADMUI-CUR-014/015/017` — the exam switch needs no assignment first; a library exam fills the lesson's files; "None" is a new exam with no grader that never blocks the certificate (SCP-112).

## 2026-11-17 (learner draft preview)

- Added `ADMUI-UNIT-PRV-001..004`, `LRNP-API-001/002`, `ADMUI-PRV-001/002`; the plain-list button is now "Outline" (two older specs click it) — "Preview as learner" opens the real course page with the draft in a new tab (SCP-113).

- 2026-11-17 SCP-28: the live lobby header has the account menu (Clerk UserButton) so a learner can sign out there; new case `DSH-LOB-014` in `tests/ui/dashboard/dashboard-learners.spec.ts`. No SQL, no new package.

- 2026-11-17 SCP-47 and SCP-48: the learner page lists lessons with fallback titles when the YouTube request fails (`LRN-EXT-001`), and a reload shows the learner's submitted code again (`LRN-PY-010`; the loader now receives the lesson id, and the draft autosave waits until the assignment has loaded). Both were `test.fixme`; both now run. No SQL, no new package.
- 2026-11-17 SCP-50: Buy Now stays on Processing while the Razorpay window is open and is given back when the learner closes it or the payment ends; `CHK-FAIL-005` is now a real test (was `test.fixme`, risk R-CK-5). `gw.dismiss()` added to the gateway stub; `CDP-PAY-009`, `CHK-ORDER-002`, `CHK-FAIL-002`, `CDP-PAY-008` and `CHK-IDEM-007` close the window before expecting Buy Now. No SQL, no new package.

- 2026-11-17 SCP-42: the success modal says "You are enrolled." for a free enrolment and keeps "Your payment is verified." for a paid one; after either, the page behind the modal shows "You are Enrolled!" without a reload (`FRE-POS-006`, `FRE-SUC-004` were `test.fixme`, risk R-FE-3; `CHK-POST-002` also checks the enrolled button). No SQL, no new package.

- 2026-11-17 SCP-54, SCP-56, SCP-32 (Python lab): View Solution appears only after the learner has submitted the lesson (`LRN-PY-012`); an empty editor is refused with "Write some code first." by the page and by `POST /api/learning/submit-assignment` (400, no row, no XP; `LRN-PY-019`, `LRNA-VAL-001`); the solution window has a dialog label, focus starts on its close button and Esc closes it (`LRN-PY-016`). Rules live in `lib/labRules.ts` (`LABR-UNIT-001..005`). Three `test.fixme` cases now run. No SQL, no new package.

- 2026-11-17 SCP-65: Buy Now and Enroll for Free give up after 30 seconds with "The request took too long. Please check your connection and try again." (`lib/fetchTimeout.ts`, `FTO-UNIT-001..004`; `CHK-ORDER-012` was `test.fixme` and now runs). No SQL, no new package.

- 2026-11-17 SCP-51 (owner decision): the minimum charge is 1 rupee or 1 dollar. A coupon that takes a price above 0 below 1 charges 1, and the sales page shows that price (`minimumCharge` and `MIN_CHARGE` in `lib/pricing.ts`, `CDP-MIN-001..003`, `CHK-AMT-019`); exactly 0 stays a free enrolment. No SQL, no new package.

- 2026-11-17 SCP-46: a failed course request on the dashboard shows "We couldn't load your courses" with a Try again button instead of "No courses yet!", and the stats and leaderboard still load (`DSH-ERR-001`, was `test.fixme`, risk R-SD-4). "No courses yet!" appears only when the request succeeded with zero courses. No SQL, no new package.

- 2026-11-17 SCP-36, SCP-37, SCP-52, SCP-64 (WhatsApp button on phones): the chat bubble shows only from tablet size up; on a phone the button is 56 px and 32 px from the edge so its pulse ring stays on screen (no sideways drag, `FRE-MOB-002` was `test.fixme` and now runs); the button and the bubble's close button have accessible names. A `Go to Dashboard` locator in `conversion-journeys` is exact since the SCP-42 change. No SQL, no new package.

- 2026-11-17 SCP-55: the Git lab has a Reset button in its status strip that clears the terminal, the commit count and the Git Graph (`LRN-GIT-010`, was `test.fixme`). Nothing is saved until Submit. No SQL, no new package.
- 2026-11-17: SCP-58 — the phone menu toggle and the code review close button get accessible names; PUB-A11Y-012 checks a phone viewport
- 2026-11-17: SCP-77 — the dashboard starts the course, stats/XP and leaderboard requests together and shows the course list as soon as the courses answer; dashboard folder 49 passed (the free-enrolment journey needs NEXT_PUBLIC_QA_FREE_COUPON_USERS)
- 2026-11-17: SCP-83 — docs/testing/sql/step9-indexes.sql (two indexes, idempotent; not yet run on QA or production) — owner runs it; no application code changed
- 2026-11-17: SCP-80 closed without a code change: public pages are static since the Next 16 upgrade (SCP-87); PRF-PRD-003 and PRF-PRD-012 pass on a production build (docs/architecture/static-public-pages.md)
- 2026-11-17: SCP-114 — on phones the page layout was 595 px wide instead of 390 (the browser zoomed out) because of oversized glow decorations; they are now clipped or capped to the screen; PUB-MOB-017 checks the layout width, which PUB-MOB-001 could not
- 2026-11-18: SCP-43 (with SCP-61, 62, 63) — catalog cards show the instructor, a currency toggle (INR/USD) and a quick preview (highlights and syllabus); no ratings (no review data); CDP-005 is a documented gap; unit tests CARD-UNIT-001..007, UI CDP-003b/008/009/014/015
- 2026-11-18: SCP-30 — enroll buttons restyled (owner's pick): payment buttons (Buy Now, popular plan) use the amber glow gradient with a line of facts under Buy Now; buttons that lead to enrolment (hero, mobile sticky bar) use the raised key look; wording unchanged; CTA-UNIT-001, 002
- 2026-11-18: SCP-88 — the Python Batch 1 exam grader marks behaviour: Q1 to Q3 are run again on hidden data and compared with the grader's own calculation, Q4 and Q5 call the learner's functions and classes; the learner's code runs in its own namespace and the score cannot be set from it; `sys.exit()` in learner code no longer ends the run with an error; unit tests EXGB-UNIT-001..009, LRNA-EXG-003 uses a real reference solution, LRNA-EXG-011 (print-only fails)
- 2026-11-18: SCP-115 (A) — after an exam submission the learner gets a result window: passing score, green with a celebration at 80% or more, red with a motivational note below, the submitted code and an improvement note per question (rule-based, from the grader); `exam-grade` also returns `attempts_left` and `notes`; unit EXR-UNIT-001..007 and EXGB-UNIT-010, API LRNA-EXG-012, UI LRN-EXM-013/014
- 2026-11-18: SCP-115 (B) — every exam submission is saved (table `exam_attempts`, SQL step 10, not yet run) and e-mailed: the learner gets the score, attempts left, the improvement note and the code as attachments, the owner gets a copy at the site mailbox; no mail from a QA server, for the admin or past 150 a day; unit EXM-UNIT-001..005, API LRNA-EXG-013 (skips until the table exists)
- 2026-11-18: SCP-115 (C) — admin portal: Code submissions has an Exam attempts view (score, result, e-mail status; the improvement note and the code open one at a time, as text); read-only API `GET /exam-attempts` and `/exam-attempts/{id}` (code only for owner and admin keys); unit EXA-UNIT-001..005, API AAPI-EXA-001..004 and UI ADMUI-EXA-002/003 skip until the table exists, ADMUI-EXA-001 runs
- 2026-11-18: SCP-81 — every /api answer is sent with Cache-Control: no-store (next.config.mjs); PRF-PRD-004 (production build) now passes, public pages stay cacheable (PRF-PRD-003/012 pass); unit ACH-UNIT-001
- 2026-11-18: SCP-116 — the admin's own exam submissions are mailed like any learner's; while the exam_attempts table is missing the Exam attempts view shows a message naming the SQL file (list answers 424 not_set_up) instead of an empty table; AAPI-EXA-005 and ADMUI-EXA-004 (run only while the table is missing)
- 2026-11-19 — SCP-118: the database numbers exam attempts (trigger, step11 SQL, LRNA-EXG-014); no new package
- 2026-11-19 — SCP-117: exam attempts tests run against the real QA table; reset clears saved attempts, ADMUI-EXA-002/003 find fixture rows by learner name. Result: all table-dependent specs pass (SCP-115)
- 2026-11-20 — SCP-119: read-only phone checks on production (tests/prod, PROD_URL, saved session via npm run prod:session); no SQL, no new package
- 2026-11-20 — SCP-120: Python lab editor was 5 px tall on phones and tablets (percentage height inside a min-height box); box now has h-[300px] below lg; LRN-MOB-006; no SQL, no new package
- 2026-11-20 — SCP-53: coupon codes no longer reach the browser (checkout boxes always call POST /api/coupons/check; lib/couponFiles.ts server only; docs examples use SAMPLE20); guard tests PRC-UNIT-020..023; no SQL, no new package
- 2026-11-20 — SCP-39: enrolment is checked on the server before /learning/[slug] and /live/[slug] are rendered (layouts + lib/courseGate.ts); AUTH-SRV-001..004, CAC-UNIT-006..008; no SQL, no new package
- 2026-11-23 — SCP-121: ADMUI-STC-001..003 (tests/ui/admin/admin-draft-starter-code.spec.ts): starter code of a Python lab in a draft course; a 404 starter falls back silently and a .docx starter opens as garbage (documented, not fixed); no SQL, no new package
- 2026-11-25 — SCP-94: QA rehearsal of the four PORTAL_* flags (all database 338 passed / 30 failed, all files 343 passed / 5 failed; coupon failures expected, LRN5B-BND-001 also passes on a production build) and production cutover-check all OK recorded in docs/architecture/cutover-runbook.md; no code, no SQL, no new package
- 2026-11-25 — SCP-122: CAT-UI-002 and CAT-UI-006 follow what the QA database publishes after the catalog import; an unlisted cohort page is 404 for a visitor and opens for the admin (the runbook line said otherwise); no app code, no SQL, no new package
- 2026-11-25 — SCP-123: a Python lab first opened without its starter saved the plain template as a draft and kept showing it after the starter was added; lib/labDraft.ts (the template is not a draft), unit tests LABD-UNIT-001..005, UI case ADMUI-STC-004; no SQL, no new package
- 2026-11-26 — SCP-124: carry-over labs read every section of the starter file (blank or # @carry keeps the learner's code, # @clear resets, other text is added under their code once); lib/labStarter.ts, LABS-UNIT-001..013, ADMUI-COS-001..003; no SQL, no new package
- 2026-11-28 — SCP-125: a starter section that begins with `# @clear` and has code below it now resets the editor to only that code (before, the marker line and the code were added under the learner's code); LABS-UNIT-014..016, ADMUI-COS-004
- 2026-11-28 — SCP-126: after Submit the "Official Solution & Code Review" window lists every step of the lab (learner code beside the solution of that step; carry-over labs show the shared code once and every solution); `lib/labReview.ts`; LABS-UNIT-020..024, LRN-PY-021
- 2026-11-30 — SCP-127 slice 1: `scripts/ci/run-suite.mjs` and `scripts/ci/suites.mjs` (the six Jenkins suites, QA-only guard); CI-UNIT-001..007
- 2026-11-30 — SCP-127 slice 2: six Jenkinsfiles, plugin list, runbook, `perf-prod` suite, JUnit reporter under `JENKINS_URL`; CI-UNIT-010..014
- 2026-11-30 — SCP-127: the Jenkins unit suite starts no dev server (`PW_NO_WEBSERVER=1`, honoured in `playwright.config.ts`); jobs read the public GitHub repo; CI-UNIT-008
- 2026-12-01 SCP-127: first `shivam-api` run on the local Jenkins (build 2, QA database): 215 passed, 15 failed, 27 skipped. Causes found in the pipeline, not in the code: the free-coupon cases need `NEXT_PUBLIC_QA_FREE_COUPON_USERS` (new credential `qa-free-coupon-users`) and the AI tutor route needs any `OPENAI_API_KEY` to load (mock key in the Jenkinsfiles). Test CI-UNIT-015.
- 2026-12-01 SCP-127: shivam-api build 3 (after #149): 228 passed, 2 failed, 27 skipped. PCP-DB-008 failure was the suite afterAll using the admin session of a skipped suite (guard added). AAPI-EXM-009 still fails: an exam_progress row for the admin on `python-beginners` exists in QA; not touched, waiting for the owner.
- 2026-12-01 SCP-127: first `shivam-ui` run (build 1, QA database, files mode, 1.2 h): 584 passed, 3 failed, 29 skipped. PCP-UI-002 was the skipped suite afterAll crash (guard added). PUB-LAND-006 is the open SCP-57 (no testimonials). ADMUI-CUR-012 fails the same way on a local run, not a Jenkins problem; cause not found yet (the page needs NEXT_PUBLIC_YOUTUBE_API_KEY, a mock value did not change the result locally). Note: the ui job needs more than the 60 minute pipeline timeout margin.
- 2026-12-01 SCP-127: first `shivam-perf` run (build 1): dev-server budgets 17 passed; the production stage failed because Playwright tried to start a second server on 3101 where the Jenkinsfile already started `next start` (suite `perf-prod` now sets PW_NO_WEBSERVER=1, CI-UNIT-008).
- 2026-12-02 SCP-129: ADMUI-CUR-012 failed in Jenkins because `NEXT_PUBLIC_YOUTUBE_API_KEY` was not set (the curriculum editor shows YouTube details only with a non-empty key; the spec mocks the call). The ui and regression Jenkinsfiles now set a mock value (CI-UNIT-015). Whole `admin-curriculum.spec.ts` locally: 13 passed with a key, 12 passed and CUR-012 failed with an empty key. Running the one test alone gives "curriculum not found" because the spec is serial.
- 2026-12-02 SCP-130: LRN5B-BND-001 failed in Jenkins with `net::ERR_NETWORK_IO_SUSPENDED` on `/learning/python-beginners-batch-2`; the failure time (00:24:48 IST) matches the Mac turning its display off (00:24:47, pmset log). It passes locally (2 passed). `scripts/ci/run-suite.mjs` now wraps the run in `caffeinate -dims` on macOS (CI-UNIT-016). The page itself was not at fault, so SCP-45 stays guarded by the test.
- 2026-12-02 SCP-131: LRN-EXT-007 waits for the Mark Complete button before clearing the cookies. `openCourse` returns at "Course Content", before the lesson has loaded; once (fresh dev server) the button never appeared after the session ended, the shape of the Jenkins failure. Fixed test: 10 of 10 passed. Not reproduced on demand (8 of 8 passed before the change). Found while verifying: LRN-PY-017 fails 2 of 3 alone with or without this change (separate defect).
- 2026-12-02 SCP-132: LRN-PY-017 (autocomplete) was a product defect, not a flaky test. The Monaco completion provider is registered once at editor mount and kept the `pyodide` value of that moment, so when the editor opened before Python finished loading, the learner never got suggestions. The provider now reads Pyodide through a ref. New LRN-PY-022 holds back pyodide.js so the editor always mounts first: 2 of 2 failed before the fix, 4 of 4 passed after (LRN-PY-017 4 of 4); learning-python-writes 35 passed; exam, read-only and git lab specs 39 passed.
- 2026-12-03 SCP-133: the lab's Python loader returned early when `window.loadPyodide` was already set, so a lesson page opened again through in-app links (Back, then View Recordings) never got Python: Run stayed disabled until a reload. Python is now loaded once per tab and kept as a promise on window. New LRN-PY-023: 2 of 2 failed before, passes after. Rounds of LRN-PY-017/022/023 after the fix: first round 5 failed (Run disabled for 90 s, not explained), then 1 failed in each of two rounds (autocomplete), then 36 of 36 passed; all four learning lab specs 75 passed.
- 2026-12-03 SCP-134: ADM-E2E-004 failed in Jenkins shivam-ui build 3 with 2 "New Free Enrollment" entries for edu instead of 1. The app writes one entry per created enrolment (`grantEnrollment`); the test counted every such entry of edu for any course and cleaned only after it ran, so an entry left by an earlier run was counted. It now also cleans before the test and counts only `New Free Enrollment (Coupon: QA100): <fixture>`. Not run locally (the QA100 user list is a Jenkins credential): first check is the next Jenkins run.
- 2026-12-03 SCP-135: every Jenkins job ends its console with a run summary table (`scripts/ci/run-summary.mjs`, logic in `scripts/ci/summary.mjs`, CI-UNIT-017..021; Playwright JSON report under Jenkins only) and publishes "Allure Report" and "Playwright Report" on the build page (CI-UNIT-022). `allure-results` is now cleaned before each run: the shivam-ui workspace held about four builds of results (2,480 files for 621 tests).
- 2026-12-04 SCP-137: shivam-api build 6 (PORTAL_MODE=database, after BIRTHDAY20 and EXISTINGSTUDENT_BATCH03 were created in the QA `coupons` table on 2026-12-03) still failed ENRA-FRE-004/007 and PAYA-AMT-004 (database coupons refuse a price below the 1-unit minimum, files mode charges the minimum, SCP-51) and PCP-DB-003 (BIRTHDAY20 now exists in QA, against the "old file codes are not imported" decision). Owner decision: keep them failing as expected failures (`test.fail`, database mode only for the first three) with SCP-137 as the reason; the behaviour question is left for later. AAPI-EXM-009 is marked the same way with SCP-128 (leftover `exam_progress` row in QA). When one passes, Playwright reports "expected to fail, but passed": remove its `test.fail` line then.
- 2026-12-04 SCP-136: new home page at `/`: PUB-LAND-001, 003/007, 004/012, 005 and 006 rewritten for the new copy (PUB-LAND-006 now passes, closing the SCP-57 gap); new `tests/ui/public/home-page.spec.ts` (HOME-UI-001..003: section order, every "See open cohorts" button, FAQ by keyboard); the admin preview spec HOMEPRV-UI-001..003 is removed with `/preview/home` — the home page replaced the old landing page.
