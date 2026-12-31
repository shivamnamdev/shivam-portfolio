# Task Plan

Phases, goals, checklists, and the approved Blueprint for the current task. See [CONSTITUTION.md](../../CONSTITUTION.md) §2–3.

## Current task

Testing programme, 2026-10-30 to 2026-11-01 (owner plan: PRDs and manual cases first, then automation, then API, database, performance). Goal: cover all QA of the portal, log every defect in Jira (epic SCP-3 stories, bugs under SCP-2), keep a dated run history.

Blueprint approved by the owner in the chat of each day ("go ahead" per step; every Jira ticket approved; fixes and PRs only on request).

- [x] UI PRDs 01 to 08: 1,168 cases in total with PRDs 09 to 15; UI automation done (PRD 01 to 08: 203, 160, 134, 111, 70, 81, 104, 81 cases automated)
- [x] API PRDs 09 to 13 (payment, enrollment, Clerk/webhook/user lookup, e-mail, AI tutor/certificate/time/XP): 127 cases, specs in `tests/api/`
- [x] Database PRD 14 (44 cases: 28 automated, 16 manual policy inventory, SQL in `docs/testing/sql/`) and performance PRD 15 (35 cases, dev server and production build)
- [x] First full run 2026-10-31: 714 tests, 643 passed, 1 flaky, 31 failed (all known defects, ticketed), 39 skipped. Page `docs/testing/runs/2026-10-31.md`; Jira SCP-78 (run log) and SCP-79
- [x] Jira: SCP-44 to SCP-85 created or updated; every story under SCP-3 carries an automation status comment
- [x] Policy inventory on QA run by the owner (2026-10-31): public read/write policies and write grants on seven tables (SCP-82); steps 1 and 2 of the fix applied by the owner on QA (2026-11-01); re-test 224 passed / 13 failed (expected) / 26 skipped
- [x] SCP-85 (unique violation answered 500) fixed on branch `fix/SCP-85-unique-violation-in-grant-enrollment`, pushed, PR to be opened by the owner; skill `.claude/skills/bug-fix-workflow` and `scripts/jira.py` on branch `docs/bug-fix-workflow-skill`
- [ ] Owner: open and merge both PRs; commit the `DB-Policy` documentation work (policy SQL, checker, PRD 14 results)
- [ ] Owner: run the policy inventory on production (read-only, POL-015), then apply steps 1 and 2 there after SCP-85 is deployed; POL-012 (backups) and POL-016 (delete one learner) are manual
- [ ] Database fix step 3 (cms_ tables, SCP-84) and step 4 (code changes before locking the other six tables, SCP-74 to SCP-76)
- [ ] Not covered yet: Firefox/WebKit full runs, security PRD (headers, `npm audit`, stored XSS in Q&A), automated accessibility scan, real Razorpay checkout, e-mail content and counts (Gmail variables are empty locally), k6 load run, CI workflow for the full suite (QA secrets), production smoke
- [ ] PRDs 05 and 07 to 15 are still "PRD draft": owner review pending

### State of the roadmap (2026-11-01)

| # | Feature | PRD | State |
|---|---|---|---|
| 1 to 8 | UI: auth, public, catalog, checkout, free enrollment, dashboard, learning, admin | 01 to 08 | Tests done; remaining cases are `test.fixme` for defects or missing access |
| 9 to 13 | API: payment, enrollment, Clerk/webhook/lookup, e-mail, AI/certificate/time/XP | 09 to 13 | Tests done; 3 e-mail content cases and 2 server-state cases manual |
| 14 | Database integrity and policy inventory | 14 | Automated cases done; 16 manual SQL cases (QA graded, production pending) |
| 15 | Performance | 15 | Baseline on dev server and production build; k6, 1000+ users and sustained load open |

Source of truth: [docs/testing/README.md](../testing/README.md), [COVERAGE.md](../testing/COVERAGE.md), [runs/README.md](../testing/runs/README.md).

## Earlier task: automation batch 1 (2026-10-27)

Automation batch 1 (2026-10-27): automate the existing manual cases, PRD 01 first; Allure report; fix SCP-29.

- [x] Sign-in helper (Clerk token), persona seeding with snapshot/restore, Allure 3, coverage script
- [x] PRD 01: 203/204 cases automated, SCP-29 fixed; full run 155 passed / 2 skipped / 0 failed
- [x] PRD 02 no-login sheets: 95 of 161 cases (71 tests, 68 pass, 3 fail on real findings)
- [ ] PRD 02 remaining 66 cases, PRD 03 (140 cases) and checkout scenarios CK-xx (questions Q11 to Q13 in `docs/testing/README.md`)
- [ ] User: commit/PR, add `SUPABASE_SERVICE_ROLE_KEY` secret to enable seeded specs in CI

### Earlier in the day: documentation hub and QA fixture

Testing documentation hub (2026-10-27): one folder (`docs/testing/`) holds every testing PRD, the feature registry and a changelog; write PRD 04 (Checkout Flow UI) in the same structure as PRDs 01–03, with testing weightage. Test cases are written afterwards, PRD by PRD.

### Discovery
- North Star: every feature has a testing PRD and a traceable history before any test is written.
- Integrations: none (docs only). Razorpay keys verified as test-mode (`rzp_test_`).
- Source of Truth: `docs/testing/` (PRDs, registry, changelog); product behaviour from code and PRD §13.
- Delivery Payload: markdown docs in the repo.
- Behavioral Rules: no code changes; PRD 04 stays `draft` until the user reviews it; decisions D1–D4 in `docs/testing/README.md` are the user's.

### Data schema (input/output)
N/A (documentation). Scenario ID format: `CK-NN` (checkout); future PRDs use their own two-letter prefix.

### Blueprint approved by user: yes (request of 2026-10-27)

### Checklist
- [x] `docs/testing/` created; PRDs 01–03 imported / moved (history kept with `git mv`)
- [x] PRD 04 Checkout Flow written (36 scenarios, weightage, testability requirements)
- [x] Registry, changelog, template
- [x] User review of PRD 04 (accepted); D1 deferred, D2–D4 decided; `TEST_DATA.md` added
- [x] Answers to Q1–Q5 recorded (2026-10-27)
- [ ] Go-ahead for the QA fixture course + QA-only free coupon (`data/`, env-gated), Clerk ids lookup, sign-in-token spike, QA env variables
- [ ] Read the xlsx test cases (Q6), map to PRD scenario ids, then automate
- [ ] Write test cases from PRDs 01–04 (next task)

### QA fixture course + free coupon (approved 2026-10-27: "Go ahead with checkout flow")

- North Star: checkout and free-enrollment UI become testable without touching the three real (closed) courses.
- Integrations: none new. Dev Clerk instance ids for the coupon come from env, not source.
- Source of Truth: `data/courses.ts`, `data/coupons.ts`.
- Shapes: course `qa-checkout-sandbox` = clone of the batch-2 course with `enrollmentClosed:false`, ₹10 / $1; coupon `QA100` = 100%, `allowedUsers` = `NEXT_PUBLIC_QA_FREE_COUPON_USERS` (comma separated Clerk ids).
- Behavioral rules: both exist **only** when `NEXT_PUBLIC_QA_FIXTURES=1`; hidden from `/courses`; never set in Vercel production. With the flag off the data is byte-for-byte the current catalog.
- [x] Implement gated fixture + hide from catalog
- [x] Verify flag off (unchanged suite) and flag on (suite + fixture visible)
- [x] Clerk read-only lookup, workbooks read (`CASE_INVENTORY.md`)
- [ ] User sets `NEXT_PUBLIC_QA_FIXTURES` / `NEXT_PUBLIC_QA_FREE_COUPON_USERS` in `.env.qa` and CI only (never Vercel production)
- [ ] Answers Q7–Q10 (`docs/testing/README.md`), then map the 517 cases to PRD scenario ids

## Previous tasks

### PR smoke suite (2026-10-26)

PR smoke suite (2026-10-26): tag existing Playwright tests `@smoke`, add public-route / auth-redirect / share-OG / webhook tests, run only `@smoke` on Chromium for every PR.

#### Discovery
- North Star: every PR runs a fast, deterministic smoke gate on Chromium.
- Integrations: Clerk (dev instance), GitHub Actions. No new secrets except CLERK_WEBHOOK_SECRET in CI.
- Source of Truth: `data/courses.ts`, `data/learning-content.ts`, `tests/`.
- Delivery Payload: GitHub PR check + Playwright HTML report artifact.
- Behavioral Rules: no email sends, no payments, no DB writes in smoke tests.

#### Data schema (input/output)

#### Blueprint approved by user: yes ("implement it", 2026-10-26)

#### Checklist
- [x] `@smoke` tag on existing specs
- [x] tests/ui/smoke.spec.ts, tests/api/webhook.spec.ts
- [x] `npm run test:smoke`, CI smoke job (chromium)
- [ ] Full 3-browser run moved to push-to-main

- [x] 2026-10-28 PRD 03 automation: 134/140 ids (6 fixme: no coupon expiry/limit/API). 8 genuine failures kept visible in Allure. Next: PRD 02 remaining 66, checkout CK-xx extras, Jira tickets for the PRD 03 findings (awaiting user approval).

## Product-wide testing roadmap (owner's precedence list, recorded 2026-10-29)

Order follows the real journey: user lands → signs in → buys/joins → learns → administers → data persists → performs under load. Layers in order: UI, API, Database, Performance.

**Phase 1 — UI**

| # | Feature | PRD | State (2026-10-29) |
|---|---|---|---|
| 1 | Authentication & role protection | 01 | Tests done (203/204) |
| 2 | Public pages & navigation | 02 | Tests partial (95/161) |
| 3 | Course catalog & pricing | 03 | Tests partial (134/140 automated; 7 genuine failures; redirect expectation corrected 2026-10-29; SCP-43) |
| 4 | Checkout flow | 04 | PRD ready; mocked-gateway scenarios covered by PRD 03 specs, CK-xx still to map |
| 5 | Free enrollment flow | 05 | **PRD draft written 2026-10-29** |
| 6 | Student dashboard & course access | 06 | PRD ready; 82 manual cases written 2026-10-30 |
| 7 | Learning lab flow | 07 | PRD draft; 107 manual cases written 2026-10-30 |
| 8 | Admin flow | 08 | PRD draft; 83 manual cases written 2026-10-30 |

**Phase 2 — API:** payment APIs (`create-order`, `verify-payment`), enrollment APIs (`enroll-free`, admin enroll), user lookup APIs (`get-all-users`, `get-clerk-users`), webhook APIs (Clerk), email APIs (`send-email`), AI tutor, certificate generation (PRDs 09 to 13).

**Phase 3 — Database:** `user_enrollments` persistence (duplicate checks, course-to-user link), Clerk user sync, admin activity log, assignment/progress records, CRM data integrity (PRD 14).

**Phase 4 — Performance:** checkout under load, login/auth under load, learning lab responsiveness, admin CRM performance, backend latency and throughput (p95/p99), peak concurrent users, fail-safe handling (PRD 15).

**Production-ready execution order:** Authentication → Course access/public pages → Purchase flow → Free enrollment flow → Dashboard/student access → Learning lab → Admin portal → Payment APIs → Enrollment APIs → Clerk/webhook APIs → Data integrity in Supabase → Performance validation.

Source of truth for status: [docs/testing/README.md](../testing/README.md) (registry) and [docs/testing/COVERAGE.md](../testing/COVERAGE.md).

## 2026-11-01 — Step 4: lock the 8 browser-writable tables (SCP-74 to SCP-76) — BLUEPRINT, awaiting approval

Branch `security/SCP-74-lock-browser-writable-tables`. Skills: supabase, supabase-postgres-best-practices, api-security-best-practices, auth-implementation-patterns (Clerk v4 and the anon-key client mean no Supabase JWT: RLS cannot see the caller, so the only safe pattern is "server routes + service role", the same as enrolments).

1. **North Star:** anon and authenticated can no longer read or write `admin_activity_log, assignment_progress, exam_progress, test_attempts, user_stats, video_comments, video_likes, video_progress`; the app behaves the same for learners and the admin.
2. **Integrations:** Clerk (session), Supabase (service role in routes). Keys exist in `.env*`.
3. **Source of truth:** the 8 tables ([docs/DATABASE.md](../DATABASE.md)).
4. **Delivery payload:** new server routes (below); pages call them instead of `supabase.from(...)`.
5. **Behavioural rules:** identity only from the Clerk session; learner routes check enrolment (or admin); inputs validated and length-capped; admin routes check the admin on the server; no new dependency.

**Browser calls found (all must move):** `app/learning/page.tsx` (user_stats read, update, insert, leaderboard read incl. e-mails), `app/learning/[slug]/page.tsx` (progress reads; video_progress insert; assignment_progress upsert x2; exam_progress upsert; video_comments read/insert; video_likes read/insert/delete; admin_activity_log insert x2), `app/admin/page.tsx` (reads of enrolments, assignment_progress, video_progress, user_stats). `test_attempts` has no code. Server routes already using the service role: track-time, xp/sync, webhook, lib/enrollments.

**Routes (input -> output):**

| Route | Input | Output | Server rules |
| --- | --- | --- | --- |
| `GET /api/learning/progress?courseSlug=` | slug | `{ completedVideoIds: string[], assignments: {videoId: submittedCode}, exam: {is_passed, attempts_used} \| null }` | session; enrolled or admin |
| `POST /api/learning/complete-video` | `{ courseSlug, videoId }` | `{ success }` | session; enrolled; idempotent (unique rule) |
| `POST /api/learning/submit-assignment` | `{ courseSlug, videoId, submittedCode }` | `{ success, firstSubmission }` | session; enrolled; size cap; user_name from Clerk; writes the activity-log row on first submission |
| `POST /api/learning/exam-result` | `{ courseSlug, score }` | `{ is_passed, attempts_used }` | session; enrolled; attempts capped at 5; score 0-100 (the score is still computed in the browser, known limit, see findings) |
| `GET /api/learning/social?videoId=` | video id | `{ comments[], likesCount, hasLiked }` | session |
| `POST /api/learning/comment` | `{ videoId, content }` | `{ comment }` | session; trimmed, max 1000 chars; name and image from Clerk |
| `POST /api/learning/like` | `{ videoId }` | `{ liked, likesCount }` | session; toggle |
| `POST /api/learning/stats` | none | `{ streak, points }` | session; streak maths moves server-side |
| `GET /api/learning/leaderboard` | none | `[{ user_name, total_points }]` (top 5, no e-mail) | session; blocked accounts filtered here |
| `GET /api/admin/dashboard-data` | none | `{ enrollments, submissions, videoProgress, userStats }` | admin only |

**Database (run last, on QA first, then production, after the code is deployed):** `revoke all on <8 tables> from anon, authenticated; drop policy "Allow public read/write" on <each>;` RLS stays on with no policy (deny all). Order matters: deploy code, then lock. Rollback = re-create the policy and re-grant (script kept in `docs/testing/sql/`).

**Tests:** unit-style API tests for each route (401 without session, 403 not enrolled, happy path, validation), UI specs for learning/dashboard/admin must still pass, DB specs DBI-ACC / DBI-POL updated so the 8 tables must be unreadable for anon (the tests for the old behaviour flip from "documents the gap" to "enforces the rule").

**Risks:** many UI specs seed or read these tables with the anon key (will be moved to the service role helpers); the admin page and leaderboard change data source; `user_enrollments` is still publicly readable and holds e-mails (separate follow-up, not part of this step).

**Open questions for the owner:** (a) OK to remove e-mails from the leaderboard response (the UI only shows names and points)? (b) OK to cap exam attempts at 5 on the server? (c) split into 3 PRs (learner routes, admin route, database lock) or one? I recommend three.

**Progress 2026-11-01 (PR 1, learner routes):** owner approved the blueprint (drop e-mails from the leaderboard, cap exam attempts at 5, three PRs). Done: `lib/learnerApi.ts`, nine `/api/learning/*` routes, both learner pages call them, `learner-apis.spec.ts` (8 pass, 1 skip: QA has no `video_likes`). Learning and dashboard UI specs: 106 passed, 8 skipped, 1 spec updated (`LRN-PLY-010`); `LRN-PY-017` is the known flaky Monaco case; `DSH-CHG-005` needs `NEXT_PUBLIC_QA_FREE_COUPON_USERS`, which this run did not set (to confirm on the next full run). Next: PR 2 (admin data route), PR 3 (database lock).
**Progress 2026-11-01 (PR 2, admin data route):** `GET /api/admin/dashboard-data` (admin only, a failed list comes back empty and is named in `failed`); the admin page no longer imports the Supabase client. Admin API and UI specs: 40 passed, 2 skipped; the 6 that timed out in the long run passed when re-run. PR 3 (database lock) must wait until PRs 1 and 2 are deployed.

**Progress 2026-11-01 (PR 3, database lock):** `step4-lock-learner-tables.sql` (+ rollback) written, not run. Order for the owner: merge and deploy PR 1 and PR 2, run the script on QA, run the QA suites (DBI-ACC-004..008 must pass), then production after a backup.

## 2026-11-02 (enrolments route, last open table)

Blueprint (owner: "do it yourself" after the like-button PR merged): input `GET /api/learning/enrollments` (session only) -> `{ success, slugs: string[] }`; source of truth `user_enrollments` read with the service role; then `step5-lock-user-enrollments.sql` removes the public read. Callers moved: `app/learning/page.tsx`, `app/learning/[slug]/page.tsx`, `app/live/[slug]/page.tsx`, `components/ActiveCohorts.tsx`; `app/share/[videoId]/page.tsx` uses `supabaseAdmin`.

- [x] Route, five callers, test spec, SQL script, docs
- [ ] Owner: deploy, run step 5 on QA then production, re-run `tests/db`

- [x] 2026-11-02: owner ran steps 4 and 5 on production; inventory graded (no policies, no anon grants, counts unchanged). SCP-74 to SCP-76 closed.

- [x] 2026-11-02: step 5 run on QA; `tests/db` 27 passed, 0 failed (DBI-ACC-003 passes). Open: POL-012 (backups are a paid feature, not available), POL-016, Jira token rotation, server-side exam scoring.

- [x] 2026-11-02: POL-016 run on QA by the owner (`user_stats` 4 to 3; per-table zeros not reported). POL-012 not available (backups are a paid feature). Jira token rotated and verified.

## 2026-11-02 Blueprint: server-side exam grading (awaiting owner approval, no code written)

**North Star:** a pass is only recorded when the server itself ran the learner's code against the grader and got a score of 80 or more.

**Integrations:** Clerk session, Supabase (`exam_progress`, service role), `pyodide` npm package in Node (new dependency, not in `package.json` today; the browser loads it from a CDN). No new keys.

**Source of truth:** `exam_progress` (attempts, pass, last score). The grader script moves out of `data/learning-content.ts` (shipped to every browser) into a server-only file `lib/examGraders.ts`, keyed by `courseSlug`; the client data keeps only the exam's title and file URLs.

**Data shapes**
- Request `POST /api/learning/exam-grade` `{ courseSlug: string, files: Record<string,string>[], inputs: string[] }` (one file map per step, as the page builds them today; `inputs` = the answers the learner typed into `input()` pop-ups, in order, max 200 items of 1,000 chars); total code capped at 200,000 characters.
- Response `{ success: true, score: number (0-100, integer), is_passed: boolean, attempts_used: number, report: string }`; errors: 400 invalid, 401, 403 not enrolled or no attempts left, 408 time limit, 500.
- `POST /api/learning/exam-result` stops accepting a score from the browser (refused with 410/403); only the grade route writes `exam_progress`.

**Behavioural rules:** attempt cap 5 (admin exempt) and pass mark 80 stay as today; the attempt is counted before grading starts (a crash or timeout still uses an attempt); one grade at a time per learner; 20 s time limit and 64 KB report cap per run; the score comes from the grader's own computation, never from text the learner's code printed (the learner's stdout is captured separately from the grader's result value); runs in a separate Node worker, no file, network or `os` access for the Python code.

**`input()` handling (owner request):** the learner still runs the exam locally first, with the existing pop-ups and the existing watchdog that is paused while a pop-up is open, and the browser records what they typed. The server replays the code with `input()` answered instantly from `inputs`, so the 20 s limit measures only compute time and a slow typist never times out. Asking for more answers than recorded raises `EOFError`, as today. `inputs` never affect the score directly; they are only data the learner's own program receives.

**Known weakness of the grader itself (not changed by this task):** it scores by matching the learner's *printed text* with regular expressions (for example the names `Jaskeerat` and `Amit`), so a program that only prints the expected words can pass without doing the work. Moving grading to the server stops forged scores but not this. Fixing it means rewriting the grader to call the learner's functions with fresh inputs; proposed as a follow-up, not part of this task.

**Risks to check first:** Pyodide cold start inside a Vercel function (time and memory), bundle size, and whether the time limit can stop an infinite loop (worker termination). A spike on QA decides this before the route is built; if it does not fit, fall back to the external runner or the limits-only option.

**Plan:** 1) spike: run Pyodide in a Node worker locally and on a Vercel preview, measure; 2) grader file and route; 3) page change (send code, show returned report); 4) tests: `LRNA-EXM-*` updated, new cases (a 40 s pause between `input()` answers does not time out, input list exhausted gives EOFError, forged score refused, learner printing `EXAM_SCORE: 100` still gets the real score, infinite loop times out, attempt cap, not enrolled); 5) docs (PRD 07/13 cases, changelog).

- [x] 2026-11-02 server-side exam grading built on `feat/server-side-exam-grading`: `lib/examGraders.ts`, `lib/examWorker.mjs`, `lib/runExam.ts`, `app/api/learning/exam-grade`, page change, 10 new tests. 30 tests pass locally; `next build` traces Pyodide into the route.
- [ ] Owner: open the PR, check the Vercel preview (cold start and memory of `/api/learning/exam-grade`), then merge. Follow-up task: rewrite the grader (it scores printed text and name checks, and shares one Python session with the learner).

## 2026-11-04 · Admin portal and learner portal epic (Blueprint proposed, awaiting approval)
Plan: `docs/architecture/admin-portal-plan.md` (branch `epic/admin-portal`). Phases: 0 Blueprint, 1 Admin API + Swagger, 2 Content API, 3 Engagement and operations API, 4 Admin portal UI, 5 Learner portal reads the database, 6 Hardening and cutover. Decisions D1 to D8 answered 2026-11-04 (section 11.1 of the plan); new questions Q1 to Q8 in 11.2. **Halt rule: no implementation code until the owner approves this Blueprint (Q8).**
- [x] Owner answers D1 to D8; D7 = no new packages (hand-written validators and OpenAPI), swagger-ui-react upgrade only
- [x] Coupons: three kinds (open, selected students, one-time), mandatory expiry; existing coupons kept aside
- [x] Q7 approved 2026-11-04: a price or discount result above zero and below the payment minimum is refused at creation
- [x] **Q8 Blueprint approved by the owner on 2026-11-04** (phases 0 to 6 as written in the plan, incl. three coupon kinds, no new packages)
- [ ] Approval recorded here
- [x] PRD 17 (admin API) case list written (`docs/testing/prd/17-admin-api.md`, 46 cases)
- [ ] Jira tasks created per phase

### Phase 1 progress (SCP-89, branch `admin-portal/p1-api-foundation`)
- [x] Slice 1 (2026-11-04): SQL for the 4 tables (`docs/testing/sql/step7-admin-api-tables.sql`, **not run**), `lib/adminApi/` core (permissions, envelope, hand-written validators, payment minimum, API keys, guard, audit), middleware entry for `/api/admin/v1`, 9 unit cases passing.
- [x] Owner ran step7 SQL on QA (2026-11-04).
- [x] Slice 2 (2026-11-04): routes for courses (CRUD, publish, unpublish, archive, restore, duplicate), cohorts (single and plan pricing, links, open and close enrolment, status), coupons (everyone, selected students by e-mail, one-time; generate up to 200; list states; payment-minimum rule both ways), learners picker, audit (read only), API keys, OpenAPI 3 document and `/admin/api-docs`, contract test, write rate limit, redemption library for one-time codes. 47 PRD cases written; automated specs in `tests/api/admin-api-*.spec.ts`, `tests/db/admin-coupon-redemption.spec.ts`, `tests/unit/admin-api-core.spec.ts`.
- [ ] Owner manual test (`docs/testing/admin-api-manual-guide.md`), PR, step7 SQL on production, then import script (after `course-cta-update-3`), then phase 2.


### Phase 2 progress (Content API, branch `admin-portal/p2-content-api`)
- [x] Blueprint approved by the owner 2026-11-04 (`docs/architecture/admin-portal-phase2-content-api.md`, recommended option on all five decisions). Keyed by cohort slug.
- [x] Core library `lib/adminApi/curriculum.ts` + 17 unit tests (2026-11-04)
- [x] Store helper, 11 routes, OpenAPI, 7 API tests, PRD 18 + cases, sample requests (2026-11-04). `npm run test:admin-api`: all pass
- [ ] Owner review, PR into `epic/admin-portal`
- [x] Curriculum import (2026-11-04): endpoint `POST /import/curriculum` (dry run default, owner only) instead of a script: the repo has no TypeScript runner. Courses, cohorts and coupons import waits for course-cta-update-3.

### Phase 3 progress (Engagement and operations API, branch `admin-portal/p3-engagement-api`)
- [x] Blueprint approved by the owner 2026-11-05 (`docs/architecture/admin-portal-phase3-engagement-api.md`, recommended option on all five decisions: three slices and three PRs, plain-text e-mail templates, immediate explicit e-mail sends only, four settings, revoking a paid enrolment refused unless `force` by the owner session).
- [x] Slice 3a (2026-11-05): banners (CRUD, life cycle, `visibleBanners`), settings (4 keys, S2 rule), e-mail templates (plain text, safe render, preview); 20 unit and 8 API tests; PRD 19 and cases; OpenAPI. No SQL. Setting keys are kebab-case (`announcement-email-cap`, `daily-email-cap`, `support-phone`, `support-email`) because `content_docs.key` only allows lower case.
- [x] Slice 3b code (2026-11-05): `lib/adminApi/notifications.ts` (pure rules), `notificationStore.ts`, 6 routes under `notifications/`, `rate_limit_take`, OpenAPI, PRD 19 section 6, 11 unit tests passing. `notifications:send` is owner only.
- [ ] Owner runs `docs/testing/sql/step8-notifications.sql` on QA, then the 6 API tests (`AAPI-NTF-001` to `006`) run; manual real-send case `AAPI-NTF-M-001`
- [x] Slice 3c code (2026-11-05, branch `admin-portal/p3c-operations-api`): `lib/adminApi/enrolments.ts` (pure rules), `enrolmentStore.ts`, routes `enrolments`, `enrolments/{id}`, `reports/{name}`, `exports/{file}`, OpenAPI, PRD 19 section 7, 9 unit and 7 API tests. No SQL. Decision (asked, answered): revoke protects everything the admin API did not grant itself (no `source` column), matched by the exact enrolment id in the grant audit entry.
- [ ] Manual case `AAPI-ENR-M-001` (CSV in a spreadsheet)

### Phase 4 progress (Admin portal UI, branch `admin-portal/p4-admin-ui`)
- [x] Blueprint approved by the owner 2026-11-05 (`docs/architecture/admin-portal-phase4-admin-ui.md`; recommended option on all four decisions: five slices and five PRs, old `/admin` page kept until 4e, dark theme, admin-only read-only preview in 4c).
- [x] Slice 4a code (2026-11-05): `lib/adminUi/{client,nav}.ts` (pure helpers), `components/admin/{AdminShell,ui,useAdminApi}`, server-guarded group `app/admin/(shell)/` with Overview, Audit log and API keys, the "Switch to admin portal" link in `Navbar` (closes SCP-41), 5 unit and 9 UI tests. The classic `/admin` page and its tests are untouched; its server guard comes with 4e. Step 8 SQL confirmed applied by the owner.
- [x] Slice 4b code (2026-11-05): `lib/adminUi/forms.ts` (pure), `LifecycleBar`, `PricingEditor`, `useAdminList`, screens `courses`, `courses/{slug}`, `cohorts`, `cohorts/{slug}`; 9 unit and 9 UI tests; PRD 20 section 5. Course pitch is a JSON box for now. No SQL, no new package.
- [x] Slice 4c code (2026-11-05): `lib/adminUi/curriculum.ts` (pure), `components/admin/curriculum/{useCurriculum,LessonPanel,OutlinePreview,ImportPanel}`, screens `curriculum` and `curriculum/{cohort}`; 8 unit and 8 UI tests; PRD 20 section 6. Layout and reorder (buttons, no package) chosen by the owner. The import "Apply" path is a manual case.
- [x] Slice 4d-1 code (2026-11-06): `lib/adminUi/{coupons,settings}.ts` (pure), `components/admin/coupons/fields`, screens `coupons`, `coupons/{code}`, `settings`; 9 unit and 6 UI tests; PRD 20 section 7. 4d is delivered in two parts (owner decision). Found and fixed: JSON compared with a key order the database does not keep (coupons, cohort pricing, lesson resources).
- [x] Slice 4d-2 code (2026-11-06): `lib/adminUi/engagement.ts` (pure), `components/admin/engagement/{BannerFields,SendEmailDialog}`, screens `banners`, `banners/{slug}`, `notifications`, `notifications/{id}`, `email-templates`, `email-templates/{key}`; 9 unit and 7 UI tests; PRD 20 section 8. The send dialog shows count, a sample of at most 5 and both caps and needs a tick; no e-mail is sent by any test.
- [x] Slice 4e code (2026-11-06): `lib/adminUi/people.ts` (pure), `adminDownload` helper, screens `enrolments` and `reports`, nav Reports entry; 5 unit and 5 UI tests; PRD 20 section 9. Classic page features are not removed here (retired as a whole after 4f).
- [ ] 4e follow-up: none. Next:, 4f (student progress and code submissions, added later at the owner's request; needs a small read-only API first; the classic `/admin` page stays until 4f is done)

## 2026-11-06 Slice 4f Blueprint (PROPOSED, awaiting owner approval): student progress, code submissions, engagement

**Owner decisions so far:** scope is three screens (progress, submissions, engagement) so the classic `/admin` page can be retired; code is returned only for one opened submission, never in a list, to the owner and admin keys only, and opening is not audited; at the end of 4f `/admin` becomes a redirect to `/admin/overview` and the PRD 08 specs that drive the classic page are retired or rewritten in the same change.

1. **North Star:** an admin sees how each learner is doing (progress, submitted code, time spent) from the new portal, with the same numbers the classic page shows, and the classic page goes away.
2. **Integrations:** Supabase only (service role, server side): `user_enrollments`, `video_progress`, `assignment_progress`, `user_stats`; Clerk for names and e-mail (display). No new keys, no SQL, no new package.
3. **Source of truth:** the four tables above. Lesson totals per cohort come from the cohort's **published** curriculum document when it has one, otherwise from the static curriculum map in `data/` (what the classic page uses). If neither knows the cohort, totals and percent are `null` (shown as a dash), never guessed.
4. **Delivery payload (read-only, admin API v1, all lists paged by cursor, `limit` 1 to 100):**
   * `GET /progress?cohortSlug&userId&q` -> `{ items: [{ userId, name, email, cohortSlug, videosDone, totalVideos|null, assignmentsDone, totalAssignments|null, percent|null, lastActivityAt|null }], nextCursor }`. One row per enrolment. `percent = round((videosDone + assignmentsDone) / (totalVideos + totalAssignments) * 100)`, capped at 100, `null` when the total is unknown or 0.
   * `GET /submissions?cohortSlug&userId&q` -> `{ items: [{ id, userId, name, email, cohortSlug, lessonId, lessonTitle, completedAt, codeLength }], nextCursor }`. **No code in a list.**
   * `GET /submissions/{id}` -> the same fields plus `submittedCode` (text). Permission `submissions:read-code` (owner and admin keys; **not** staff keys). A staff key gets 403.
   * `GET /engagement?q` -> `{ items: [{ userId, name, email, totalTimeSeconds, currentStreak, lastActiveDate }], nextCursor }`, most time first.
   * Permissions: `progress:read` and `engagement:read` (read-only roles, so staff keys may read them), `submissions:read` (list, staff may read) and `submissions:read-code` (owner and admin keys). OpenAPI and the contract test are extended; PRD 19 gets a section for these routes.
5. **Behavioural rules / Do Not:** read-only (no writes, no audit entries); the list routes never return code or any payment, token or link field (only the named columns are selected); `q` searches name and e-mail with the existing safe pattern; an unknown id is 404; counts are computed on the server by one pure function with unit tests (`lib/adminApi/progress.ts`): percent, lesson title lookup, totals source. The UI shows a lesson title, never a raw video id, and shows code in a read-only box (escaped, never as HTML).
6. **UI (slice 4f, after the API):** screens `/admin/progress`, `/admin/submissions` (a "View code" dialog that loads the code on open, with a copy button), `/admin/engagement`; nav entries become ready. Then `/admin` redirects to `/admin/overview`, the "Learner CRM (classic)" nav entry is removed, and the classic page and its `dashboard-data` route are deleted only after the new screens cover every tab (the enrolment form, directory, progress, submissions, engagement).
7. **Tests that ship with it:** unit (`tests/unit/admin-api-progress.spec.ts`: percent, totals source, title lookup, row shaping, permissions; `tests/unit/admin-ui-progress.spec.ts` for the screen helpers with drift guards); API (`tests/api/admin-api-progress.spec.ts`: lists, filters, paging, no code in a list, 403 for a staff key on code, 404 on a bad id, no stray columns); UI (`tests/ui/admin/admin-progress.spec.ts`). The classic-page specs (PRD 08) that cover things now in the new portal are mapped one by one (kept, rewritten against the new screen, or retired with a reason in `docs/testing`).
8. **Order of work:** (a) API and its tests, shown to you; (b) the three screens, shown to you; (c) retire the classic page, separate commit. Each is committed only when you ask.
- [x] Slice 4f(a) API (2026-11-06, Blueprint approved): `lib/adminApi/{progress,progressStore}.ts`, routes `progress`, `submissions`, `submissions/{id}`, `engagement`, 4 permissions, OpenAPI, PRD 19 section 8; 11 unit and 6 API tests passing. Next: 4f(b) screens, then 4f(c) retire the classic page.
- [x] Slice 4f(b) screens (2026-11-06): `lib/adminUi/progressView.ts`, `components/admin/{useCohortSlugs,progress/CodeDialog}`, screens `progress`, `submissions`, `engagement`; all nav entries ready; 4 unit and 3 UI tests; PRD 20 section 10. Cohort filters now list cohorts that have enrolments (also on Enrolments). Next: 4f(c) retire the classic page.
- [x] Slice 4f(c) (2026-11-06): Learners directory (`GET /learners` extended with joinedAt, enrolments, status and paging; screen `/admin/learners`), classic `/admin` page retired (redirect to `/admin/overview`, sidebar entry removed), PRD 08 specs retired or rewritten with a mapping (PRD 08 section 12). The routes `get-all-users`, `dashboard-data` and `admin/enroll` are kept for now (owner decision) and deleted in a later clean-up.

## 2026-11-06 Phase 5 Blueprint (APPROVED 2026-11-06): the learner portal reads the database
Full text: `docs/architecture/admin-portal-phase5-learner-portal.md`. Owner decisions given: one server flag per slice (`PORTAL_CATALOG`, `PORTAL_LEARNING`, `PORTAL_ENGAGEMENT`, `PORTAL_COUPONS`, default `files`, per-request fallback to the data files); non-payment slices first, payments (5d) after `course-cta-update-3` merges; the four old coupons are not imported (recreate what is needed before turning `PORTAL_COUPONS` on); the bell starts empty.
- [x] 5a Catalog (2026-11-06, built, shown for review; see PRD 21): `lib/catalog` (server only), sales pages and home read published courses and cohorts without private links, support phone and e-mail from settings, tag revalidation.
- [x] 5b Learning content and private links (2026-11-06, built, shown for review; see PRD 21 section 3): published curriculum into the learning, share and certificate code; `liveLink` and `whatsappLink` leave the client bundle and are served by `GET /api/learning/links/{slug}` after the enrolment check (SCP-45).
- [x] 5c Banners, notification bell (2026-11-06, built, shown for review; see PRD 21 section 4) (`GET /api/learning/notifications`, `POST .../read`), e-mail templates in the mails; the unused `UrgencyBanner` is removed.
- [x] 5d (2026-11-06, built on `integrate/course-cta-update-3` merged with the phase 4 and 5 work; owner chose to build on that branch): `lib/catalog/{couponRules,commerce}.ts`, `POST /api/coupons/check`, the three payment routes read published cohort prices and portal coupons with hold, spend and release of one-time codes; plan cards follow the price source; see PRD 21 section 5.
Exit: the learner suites pass with every flag on `files` and on `database`; a bundle test shows no private link, coupon code or flag name in client JavaScript.


## 2026-11-06 Phase 6 Blueprint (APPROVED 2026-11-06, "6 plan looks good"): hardening and cutover
Full text: `docs/architecture/admin-portal-phase6-cutover.md`. Slices: 6a retire `dashboard-data`, `admin/enroll`, `get-all-users` (and `get-clerk-users` if unused); 6b admin phone and keyboard specs, Grant form for file cohorts, lint and tsc clean; 6c `scripts/cutover-check.mjs` and the cutover runbook (order: catalog, learning, engagement, coupons); 6d roles (skipped); 6e soak (14 days, zero fallback lines) then remove the data-file fallback, only on the owner's word. Production SQL steps 4 to 8 applied by the owner 2026-11-06.
- [x] 6a (2026-11-07): four legacy routes deleted, tests mapped, `GONE-*` added. [x] 6b (partly): admin phone and keyboard specs; lint is not configured in this repo (`next lint` asks to set it up, which would install packages: not run) and `tsc` is clean; the Grant form for file-only cohorts is not done. [x] 6c: `scripts/cutover-check.mjs`, runbook. [ ] run of the runbook on QA (needs the import first), [ ] 6e after the soak, on the owner's word

## 2026-11-07 Phase 6e Blueprint (PROPOSED, awaiting owner approval): retire the data files as a runtime source
Full text: `docs/architecture/admin-portal-phase6e-retire-files.md`. Gate: all four flags `database` in production for the soak (14 days proposed, zero fallback log lines), `cutover-check` OK, owner backup taken. Slices 6e-1 safety net (stale copy or friendly error instead of the files), 6e-2 close SCP-53 (no coupon code in the client bundle, browser coupon check removed), 6e-3 remove the flags, 6e-4 move the data files to `seed/` and keep only the QA fixture, 6e-5 `scripts/seed-qa.mjs` and the 42 test files. Owner decisions needed: database-down behaviour, test data source, curriculum import tool, soak length.
- [ ] Owner approval of the Blueprint and of the four decisions
- [ ] Gate met (production soak, backup). Soak started 2026-11-30: owner reports all four flags `database` in production (`PORTAL_COUPONS` switched on 2026-11-30, coupons verified; SCP-94 Done). Earliest end 2026-12-14 (14 days) with zero `catalog:`, `commerce:`, `learning:`, `engagement:` log lines; backup and `cutover-check` for all four flags still to do
- [ ] 6e-1 to 6e-5

## 2026-11-07 Draft preview Blueprint (PROPOSED, awaiting owner approval): admin sees draft courses and cohorts as a learner would
Full text: `docs/architecture/admin-portal-draft-preview.md`. Requested by the owner: drafts must be visible to the admin only. Recommended design: admin-only `/preview/courses` pages that render the real sales page from the portal's data in any status (public pages untouched and still cacheable); decisions: design A or B, show archived, preview checkout off.
- [x] Owner approval 2026-11-07 (design A with the real cards and page reused; archived hidden by default with an "archived only" dropdown; read-only preview)
- [x] Slice 5e built 2026-11-07: `lib/catalog/{preview,previewView}.ts`, shared `components/catalog/{CourseGrid,CourseSalesView,PreviewFilter}.tsx`, `app/preview/**`, entry points; 6 unit and 7 UI tests (see PRD 21 section 6)

## 2026-11-13 Recorded courses Blueprint (PROPOSED, awaiting owner approval): sell only recorded courses, old live courses enrolled-only
Full text: `docs/architecture/recorded-courses.md`. New routes `python-foundation` and `git-beginner`; old courses hidden from the catalog and reachable only by enrolled learners and the admin; shared lesson links of old courses open only for enrolled learners; admin enrolment unchanged. Video ids stay blank (no recordings yet); Git outline comes later.
- [ ] Owner approval and the four pending decisions (section 9 of the full text)
- [ ] Step 1 access rules, step 2 new course entries and `format`, step 3 learning content, step 4 tests and docs

## 2026-11-14 Curriculum editor parity Blueprint (APPROVED 2026-11-14, built on branch feat/curriculum-editor-parity): everything in data/learning-content.ts doable in the editor
Full text: `docs/architecture/curriculum-editor-parity.md`. Findings: git lab solution link is dropped on save (bug); document lessons need a direct "Add a document" path; assignment fields carry raw labels; YouTube title, description and thumbnail not shown; exam only a row badge. Owner confirmed: continued assignment = carryOverCode; exam and YouTube details must be visible in the portal.
- [x] Owner approval; exam stays read-only with a card; no hidden-lesson toggle; the Advanced checkbox relabelled as locked-until-exam
- [x] Steps 1 to 3 built (library, panel, page); unit tests ADMUI-UNIT-CUR-009..012
- [ ] Step 4 UI tests ADMUI-CUR-009..012 on QA; step 5 docs; PR
## 2026-11-14 SCP-105 PR smoke red on main (sales-funnel cases after the recorded-courses change)
- [x] Branch `fix/SCP-105-sales-funnel-smoke` from main; Jira bug SCP-105 under SCP-2
- [x] Cause: the smoke spec visits every course as a visitor and expects the hero and "Enrollment Closed"; since PR #99 two Python cohorts are unlisted (not found for visitors) and python-foundation is recorded ("Opens Soon")
- [x] Fix in the spec only (behaviour is as decided in `docs/architecture/recorded-courses.md`); 5/5 pass locally
- [ ] Smoke and neighbour runs green, PR opened, Jira comment, owner merge

## 2026-11-13 Existing courses in the admin portal Blueprint (APPROVED 2026-11-13, built on branch feat/portal-existing-courses): add videos from the portal
Full text: `docs/architecture/portal-existing-courses.md`. Owner decisions: lessons and course records only (catalog, prices, coupons stay in the files), a one-off import of courses and cohorts, all four cohorts. New: `POST /api/admin/v1/import/catalog` and `format` on portal cohorts; then `PORTAL_LEARNING=database` on QA and production so videos added in the curriculum editor reach learners.
- [x] Owner approval; one course per cohort and publish on import accepted
- [x] Steps 1 to 3 built with unit and API tests (AAPI-UNIT-CAT-001..010, AAPI-IMP-004..007); QA rehearsal run
- [ ] Step 5 docs, PR
- [ ] Owner production actions (section 7)

## 2026-11-14 Exam switch Blueprint (APPROVED 2026-11-14, built on branch feat/exam-switch): mark the final exam in the portal, rule R6 amended
Full text: `docs/architecture/exam-switch.md`. Owner decision: exam marking moves into the portal (dedicated `PUT /curriculum/{cohort}/exam`, only for courses with a grader in code; one exam per course; purple "Final exam" badge). Pending: owner and admin or owner only; refuse removal once a learner passed.
- [x] Owner approval; owner and admin; exam optional, required for the certificate when present (added scope, section 9)
- [x] Steps 1 to 3 built with unit, API and UI tests; learner exam suite rerun
- [ ] PR, Jira Story, owner merge; owner decision on a grader for python-foundation (section 10)

## Catalog import screen (2026-11-14, SCP-110, PR #105)
- [x] Owner approved; panel "Courses and cohorts from the data files" on `/admin/curriculum` built with unit (`ADMUI-UNIT-CUR-014`) and UI (`ADMUI-CUR-016`) tests
- [ ] Owner: merge PR #105, wait for the deploy, then on production: Check courses, Apply, lessons helper; later `PORTAL_CATALOG` and `PORTAL_LEARNING=database` (cutover runbook)

## Exam library step 1 (2026-11-16, SCP-111)
- [x] Owner approved step 1; built with unit, API and UI tests
- [ ] Owner: merge the PR; choose the exam for Python Foundation in the curriculum editor
- [ ] Later, each needs its own approval: creating new exams (A, B, C or D), model-assisted grading and its consent notice (`docs/architecture/exam-library.md` sections 9 to 11)

## Exam library step 2 (2026-11-17, SCP-112, branch feat/SCP-112-exam-library-links)
- [x] Owner approved the Blueprint in chat (exam switch always usable; "Which exam?" = None or an exam of a course; library exam fills the lesson read-only; None keeps pasted links and never blocks the certificate)
- [x] Built with unit, API and UI tests (`docs/architecture/exam-library.md` section 13)
- [ ] Owner: merge the PR; on Python Foundation tick the exam on a lesson and pick "Python Batch 1 final exam"

## Learner draft preview (2026-11-17, SCP-113, branch feat/SCP-113-learner-draft-preview)
- [x] Owner approved the Blueprint in chat (new tab, keep the outline as "Outline")
- [x] Built with unit, API and UI tests (`docs/architecture/learner-draft-preview.md`)
- [ ] Owner: merge the PR

## Static public pages (2026-11-17, SCP-80, branch docs/SCP-80-static-pages-plan)
- [x] Researched on a production build: public pages are already static since SCP-87 (`docs/architecture/static-public-pages.md`)
- [x] Owner decided: no change needed, slice 1 and 2 not pursued; PRF-PRD-003 and PRF-PRD-012 pass on a production build
- [ ] Owner: merge the PR; SCP-80 closed

## Catalog cards (2026-11-18, SCP-43 with SCP-61/62/63, branch feat/SCP-43-catalog-cards)
- [x] Owner decided: build instructor, currency toggle and quick preview; no ratings
- [x] Owner approved the Blueprint (four defaults accepted)
- [x] Built with unit tests (CARD-UNIT) and UI tests; screenshots shown
- [ ] Owner: merge the PR

## Exam grader checks behaviour (2026-11-18, SCP-88, branch feat/SCP-88-behaviour-grader)
- [x] Finding written, Blueprint proposed (`docs/architecture/exam-grader-behaviour.md`)
- [x] Owner approved the Blueprint in chat (all or nothing per question)
- [x] Built with unit tests EXGB-UNIT-001..009 and API tests (`docs/architecture/exam-grader-behaviour.md` section 9)
- [ ] Owner: merge the PR; review the reference solution

## Exam result, note, e-mails and admin view (2026-11-18, SCP-115, branch feat/SCP-115-exam-feedback)
- [x] Owner approved the Blueprint in chat (`docs/architecture/exam-feedback.md`): rule-based notes, three pull requests, owner copy to the site mailbox
- [x] A: grader notes, result window (green with celebration / red with motivational note), code and notes on screen; unit, API and UI tests
- [ ] Owner: merge A
- [ ] B: `exam_attempts` table (owner runs the SQL), saving, e-mails to learner and owner
- [ ] C: admin API and "Exam attempts" screen
- [x] B built (`docs/architecture/exam-feedback.md` section 10), branch feat/SCP-115b-exam-attempts-mail; owner runs `step10-exam-attempts.sql` on QA then production, then re-runs LRNA-EXG-013 and submits one real exam to check the mails
- [x] C built (`docs/architecture/exam-feedback.md` section 11), branch feat/SCP-115c-admin-exam-attempts; the row tests skip until the owner has run `step10-exam-attempts.sql` on QA, then they must be re-run

## 2026-11-20 — SCP-53 coupon codes out of the browser (approved by the owner)
- [x] Blueprint: `docs/architecture/coupon-codes-out-of-browser.md` (browser always asks `/api/coupons/check`; `lib/couponFiles.ts` server only)
- [x] Unit guard `tests/unit/coupon-not-in-browser.spec.ts`; production bundle search shows 0 files with a code
- [ ] PR waiting for the owner; after deploy re-run the signed-out production probe; rotate the codes still in use
- [ ] Next: SCP-39 server guard for `/learning/[slug]` and `/live/[slug]` (separate PR)

## 2026-11-20 — SCP-39 server-side course gate (approved by the owner with SCP-53)
- [x] Blueprint: `docs/architecture/server-side-course-gate.md` (server layouts on `/learning/[slug]` and `/live/[slug]`; rule in `lib/courseAccess.ts`)
- [x] Unit tests CAC-UNIT-006..008; server HTML tests AUTH-SRV-001..004
- [ ] Neighbouring UI specs, PR waiting for the owner, then a production check as a not-enrolled user (needs a second production account, or rely on QA)

## 2026-11-26 — Starter code for every step of a carry-over lab (branch feat/carryover-starter-steps)
- [x] Owner request: starter file steps usable in a carry-over lesson (blank or `# @carry` = carry on, `# @clear` = plain template, other text added under the learner's code); owner answers recorded
- [x] Blueprint written: `docs/architecture/lab-starter-carryover.md`
- [x] Owner approved the Blueprint, `# @clear` kept (SCP-124)
- [x] Unit tests LABS-UNIT-001..013, code, UI tests ADMUI-COS-001..003, docs
- [x] PR #142 merged 2026-11-26 (SCP-124 Done); Python batch 2 starter file checked on production by the owner on 2026-11-28 (a wrong starter URL and the `# @clear` + code case were found and fixed, see SCP-125)
- [x] SCP-125 `# @clear` + code in one starter section: PR #143 merged 2026-11-28, owner confirmed the steps on production (Done)
- [x] SCP-126 review window after Submit lists every step: PR #144 merged 2026-11-28, owner confirmed on production (Done)

## 2026-11-30 Local Jenkins for the test pipelines (APPROVED 2026-11-30)
Full text: `docs/architecture/local-jenkins.md`. Six pipelines (unit, api, db, ui, regression, performance) on a local Jenkins, QA database only, one at a time; installed 2026-11-30 (Homebrew `jenkins-lts`, 127.0.0.1:8080, data in `~/.jenkins`).
- [x] Owner approved the Blueprint: Homebrew, existing QA project, manual + nightly, budget specs now and k6 later
- [x] Slice 1 runner and guard with unit tests (CI-UNIT-001..007)
- [x] Slice 2 Jenkinsfiles, plugin list, JUnit reporter, runbook (built, waiting for the owner's review; CI-UNIT-010..014)
- [x] Slice 3 install and first runs (2026-12-01, SCP-127): Jenkins installed, 6 jobs and 11 QA credentials created, every job run once on the QA database (PORTAL_MODE=files). unit 380 passed; db 29 passed (16 manual); perf 31 passed (4 skipped); api 228 passed, 2 failed; ui 584 passed, 3 failed; regression 1048 passed, 5 failed (1.4 h). Open and not pipeline bugs: AAPI-EXM-009 (exam row in QA, owner decision), ADMUI-CUR-012 (fails locally too), LRN5B-BND-001 (page never idle), PUB-LAND-006 (SCP-57); LRN-EXT-007 is flaky. Fixes on the way: #148, #149, #150, #151, #152. Not yet run with PORTAL_MODE=database.
- [ ] Slice 4 (optional): k6 load tests (needs its own install approval) and the Allure plugin


## 2026-12-03 Home page redesign, UX first (branch feat/SCP-136-home-redesign, SCP-136) — section order APPROVED 2026-12-03, preview built
North Star: a visitor to `/` understands who the cohorts are for, trusts the proof, and opens an open cohort's page (`/courses/[slug]`), where the existing enrollment and payment flow takes over.
- Integrations: none new. Open cohorts come from `getCatalog()` (server; database or files per `PORTAL_CATALOG`). No pricing or entitlement logic on the home page: prices shown are the catalog's own `pricing` view.
- Source of truth: catalog (cohorts), `data/testimonials.ts` (proof, to be extended with outcome headlines), instructor content in `InstructorStory`.
- Delivery: the `/` page. Data shape for the cohort strip (pure function `lib/homeCohorts.ts`, unit tested): `HomeCohort = { slug, title, format: 'live'|'recorded', statusText, duration, priceFrom: string, href }`, input `CatalogCourse[]`, output open and listed cohorts first, empty list when none (page then shows the "next batch soon" WhatsApp state).
- Testimonial shape (extends today's): `{ name, role, text, headline?, batch?, linkedin? }`, real people only.
- [x] Step 1 teardown (findings.md, 2026-12-03)
- [x] Step 2 goal and audience (owner: home page, enroll in a cohort)
- [x] Step 3 wireframe approved by the owner (section order kept as drawn)
- [ ] Step 4 content from the owner: real numbers, testimonials with outcomes, permission for any logos
- [x] Step 5a admin-only preview `/preview/home` (guard: `app/preview/layout.tsx`): `lib/homeCohorts.ts` + HOME-UNIT-001..008, sections in `components/home/`, copy in `data/homePage.ts`, `FAQ` takes optional `items`; UI specs HOMEPRV-UI-001..003; public `/` unchanged
- [x] Step 5b owner review 2026-12-03: "doesn't look that impressive"; owner chose the "personal and bold" direction (photo-led hero, proof strip, varied section styles, one shared heading style, light motion). Rebuilt on branch feat/SCP-136-home-redesign-bold: photo hero with optional intro video (`lib/homeVideo.ts`, HOMEVID-UNIT-001..003), before/after rows, timeline, featured testimonial, home instructor section, product views, two-column FAQ. Proof numbers are only those already on the site (InstructorStory)
- [ ] Step 5b-2 owner content: intro video link (`data/homePage.ts` videoUrl), more testimonials with results, real lab screenshots to replace the drawn product views
- [x] Step 5c (2026-12-04, owner: "make it the real home page") `/` renders the new page (`app/page.tsx`), `/preview/home` and its spec removed; hero always has "Explore courses" (other public specs open /courses through it) and shows "Enrolling now" above the headline when a cohort is open; PUB-LAND specs updated (PUB-LAND-006 passes), HOME-UI-001..003 added. Branch feat/SCP-136-home-go-live, based on the open PR #165. Not done: a "See open cohorts" button in the shared menu (changes every page; left for a separate decision)

## 2026-12-03 Jenkins run summary and Allure report (SCP-135, branch feat/SCP-135-jenkins-run-summary-allure) — APPROVED 2026-12-03
Owner: "approve A+B, CSP a". Nothing new installed.
- Data shape: input Playwright JSON report (`test-results/results.json`, written only when `JENKINS_URL` is set). Output of `summarize()`: `{ totals: { passed, failed, flaky, skipped, expectedFailures, notRun, durationMs }, areas: [{ area, passed, failed, flaky, skipped }], failures: [{ title, location, error }], slowest: [{ title, location, durationMs }] }`; `formatSummary()` turns it into console text.
- [ ] A. `scripts/ci/summary.mjs` (pure) + `scripts/ci/run-summary.mjs` (prints, never fails the build) + unit tests; `post { always }` of unit, api, db, ui, regression
- [ ] B. Clean `allure-results` before each run; `npx allure generate`; archive and publish "Allure Report" (HTML Publisher)
- [ ] CSP: `jenkins/init.groovy.d/` script relaxes `hudson.model.DirectoryBrowserSupport.CSP` (127.0.0.1-only Jenkins); copied to `~/.jenkins/init.groovy.d/` and applied once through the script console
- [ ] Docs: local-jenkins.md, runbook, CHANGELOG, CONSTITUTION log; one run of each changed job

## 2026-12-04 Home page: platform vision and recorded-first (SCP-138, branch feat/SCP-138-home-vision) — wireframe draft 2 APPROVED 2026-12-04

North Star: a visitor who thinks "I'm not good at tech" sees a path for themselves on the home page and starts a course. Wireframe: https://claude.ai/artifact/XcUEBQciJ3PPB8heqByyXN (draft 2). Owner will send granular course and path details later; until then the defaults below hold.

Defaults chosen for the open questions (owner to confirm or change later): hero line A; main button "Start learning"; "Tell me when it opens" = WhatsApp message (no table); doubt sessions named without a frequency, place or audience; paths "Available" only where a course exists today (Programming with Python, Git), the rest "Coming next"; the top menu is not changed.

Data shapes (`data/homePage.ts`, `lib/homeCohorts.ts`, `lib/homeLinks.ts`):
- `homePaths: { id, title, topics, status: 'available' | 'next' }[]`
- `homeJourney: { word: 'What' | 'How' | 'Why' | 'When', feel, text }[]`, `homeFears: { fear, answer }[]`
- `pickHomeCohorts(courses, isHidden) -> { recorded, live, upcomingRecorded, upcomingLive, next }` (open recorded first; a missing format counts as live)
- `whatsappLink(number, message) -> string | null` (digits only; null when no number)
- `Testimonial.startedAs?: string`

- [x] Step 1 Jira SCP-138, branch, this plan
- [x] Step 2 data + lib with unit tests (HOME-UNIT-001..008 rewritten, HOMELINK-UNIT-001..004)
- [x] Step 3 sections: hero, journey, paths, how every course works, courses (start today / live), learners, instructor, platform, FAQ, final call. Anchor `#cohorts` is now `#courses`
- [x] Step 4 UI specs updated (PUB-LAND-001/003/004/005/006/007, HOME-UI-001..005); public suite 80 passed in Chromium (Firefox and WebKit are not installed locally). Screenshots in `.tmp/home-v2/`
- [x] Found while taking screenshots: with "reduce motion" on, every home section stayed invisible (Reveal rendered a plain div in the browser but a motion div on the server, a hydration mismatch that kept opacity 0). Live since SCP-136. Fixed in `components/home/Reveal.tsx`; regression test HOME-UI-006 fails on the old code and passes on the fix

## 2026-12-06 Weekly Jenkins run and report (SCP-141, branch feat/SCP-141-jenkins-weekly) — Blueprint APPROVED 2026-12-06 ("go, with your recommendation", run on Sunday)

North Star: once a week every verification runs and one report says what passed, failed and changed. Details and data shapes: `docs/architecture/local-jenkins.md` section 9.

- [x] Step 1 Jira SCP-141, branch, this plan
- [x] Step 2 `scripts/ci/weekly.mjs` (pure) + `weekly-report.mjs` (CLI) with unit tests CI-WEEK-001..008
- [x] Step 3 `jenkins/Jenkinsfile.weekly` (cron `H 1 * * 0`), CI-UNIT-013 and CI-UNIT-030, runbook section 6b
- [ ] Step 4 owner creates the job `shivam-weekly` in Jenkins after the merge (runbook section 4) and starts it once; first real report checked then

## 2026-12-07 Nightly chain of all Jenkins jobs (SCP-143, branch feat/SCP-143-jenkins-nightly-chain) — owner request, changes the approved SCP-141 plan

North Star: every morning the owner sees the results of every test. Same chain and report as SCP-141, run every night (about 00:30, about 3 hours), compared with the previous night; regression loses its own 02:00 timer.

- [x] Jira SCP-143 (linked to SCP-141), branch
- [x] Rename weekly to nightly (Jenkinsfile, scripts, tests CI-NIGHT-001..008), timer `H(30-59) 0 * * *`, caffeinate step, CI-UNIT-013/030, runbook 6b, local-jenkins.md
- [ ] Owner creates `shivam-nightly` in Jenkins after the merge and runs it once; first morning report checked

## 2026-12-06 Open Labs: HackerRank-style labs for every course (branch feat/open-labs-blueprint) — Blueprint APPROVED 2026-12-06 (owner: "approve, go with your recommendations"; Q1 amended: one open challenge per track, guest Submit, sign-in dialog on Next to save progress)
Full text: `docs/architecture/open-labs.md`. Owner request: labs written in the portal (not GitHub files), new Labs navigation, Git, Linux and Python first, HackerRank-style screen for all courses; owner will describe each course's lab shape (form in section 9 of the document).
North Star: author a challenge in one form, prove it with "Run my solution", publish, learner practises on `/labs` with Run (samples) and Submit (all tests, hidden tests on the server).
Data shapes: `Track`, `Challenge`, `Check` (stdout, call, git-state, fs-state, used-command) in `content_docs` kind `lab` (no SQL); `LabAttempt` table `lab_attempts` (SQL step 11, owner runs on QA first). No new package; Python Submit reuses the sandboxed worker of `lib/runExam.ts`.
- [x] Owner approves the Blueprint and answers Q1 to Q7 (section 11): all recommendations taken, Q1 amended (section 3a), 2026-12-06
- [x] L1 foundation (2026-12-07, branch feat/SCP-142-labs-l1): types, validators, evaluators, learner view, python grader, admin API with verify and publish, OpenAPI, unit tests (46 passed with the contract spec) and API specs written but NOT run (need SQL step 11a on QA); `POST /labs/reorder` deferred to L2
- [x] L2 admin Labs screen (2026-12-07, branch feat/SCP-142-labs-l2): `/admin/labs` and the challenge editor (tests table, Run my solution, Try as learner preview, publish controls); unit tests AUI-LAB-001..010, UI specs ADMUI-LAB-001..004 (labs API mocked until SQL 11a); owner reviewed, merged via PR #174
- [ ] L3 learner Python labs (2026-12-07, branch feat/SCP-142-labs-l3): `/labs` and `/labs/[track]/[slug]`, Run in the browser (Pyodide in a Web Worker, sample tests only), Submit on the server (all tests, saved for signed-in learners), hints one at a time, solution after a saved submission, guest open question with the sign-in dialog and claim; SQL step 11b `lab_attempts` (step 11 is taken by the exam attempt number); see open-labs.md section 15
- [ ] L4 Git labs (2026-12-07, branch feat/SCP-142-labs-l4): new pure simulator `lib/labs/gitSim.ts` on the `GitRepoState` model (the learning page's git terminal is an inline toy with random ids and no history, so it cannot be replayed); learner Git workspace (terminal, commit graph, files) with Run in the browser and Submit replayed on the server; admin verify and publish for git; starting-repository builder and git rule fields in the editor. Import of existing git labs moves to L6 (today's git labs are markdown steps on GitHub, no state to import). See open-labs.md section 16
- [ ] L5 Linux labs (2026-12-07, branch feat/SCP-142-labs-l5): new pure simulator `lib/labs/linuxSim.ts` (file tree, 25 commands, pipes, redirects, && || ;, quotes, wildcards, safe grep matcher with a work budget); learner Linux workspace (terminal with prompt, file panel) with Run in the browser and Submit replayed on the server; admin verify and publish for linux; starting-files builder, solution recorder and file rule fields; shared terminal (`components/labs/Terminal.tsx`, `lib/labs/commandLab.ts`). See open-labs.md section 17
- [ ] L6 import and reports (2026-12-07, branch feat/SCP-142-labs-l6): import of the courses' labs as drafts (owner decisions: Python drafts with one test from running the solution; git init in the simulator so both Git labs import; Labs report and "Practice this course" link); `POST /import/labs` 5 a call, `GET /reports/labs`; fix: missing `lab_attempts` is `PGRST205` on Supabase. See open-labs.md section 18
- [ ] L7 lesson links and default shapes (2026-12-07, branch feat/SCP-142-labs-l7): owner chose "Lesson links + defaults", the author picks the challenge per lesson in the curriculum editor, Linux unchanged. `Lesson.practice` (challenge slug), resolved to live challenges only by `GET /api/learning/content`, "Practice this lesson" on the learning page. See open-labs.md section 19
- [ ] SCP-144 and SCP-145 (2026-12-08, branch fix/SCP-144-145-labs-track-draft-phone-wrap, PR waiting for the owner): notes in the challenge editor and track panel when a draft track hides published challenges (production /labs was empty after the owner published challenges); statement text wraps long unbroken lines on a phone. Next, for approval: choose what to import (checkboxes), clearer import states, Labs learner preview
- [ ] Labs import selection, clearer import states, Labs learner preview (2026-12-08): Blueprint APPROVED (calls of 5; list plus real draft page). Slice 1 (import selection and states) merged (PR #183); slice 2 (Labs learner preview, /preview/labs and the draft challenge page) built on feat/SCP-142-labs-learner-preview, open-labs.md section 22
- [ ] Labs import leaves deliberate errors out (2026-12-08, branch feat/SCP-142-import-drop-demo-errors): owner request ("change the importer to drop the deliberate error") after Day 01 could not be published on production; kept only when the solution then passes; existing drafts are not changed (delete and import again). open-labs.md section 23
- [ ] Labs Publish always publishes, failing tests shown in the admin portal (2026-12-08, branch feat/SCP-142-publish-with-failing-tests): owner request; Blueprint APPROVED 2026-12-08 (both recommendations), built with unit, API and UI tests; open-labs.md section 24

## 2026-12-08 — Labs catalog tabs and practice-list layout (SCP-142) — Blueprint APPROVED 2026-12-08 ("approved, go with your recommendations")

Branch `feat/SCP-142-labs-catalog-tabs`. Blueprint: `docs/architecture/labs-catalog-tabs.md`. Later: several tables per track by question level (Blueprint section 7).
- [x] `lib/labs/catalogTabs.ts` + unit tests (LABTAB-UNIT-001..006)
- [x] `/labs` page: tabs, header card, track picker, search, track tables, progress ring
- [x] UI specs (LABTAB-UI-001..006, chromium + webkit, phone) + screenshots to owner
- [x] Docs: open-labs.md section 25, CHANGELOG, CONSTITUTION log

## 2026-12-08 — Labs: one table per question level inside a track (SCP-142) — Blueprint APPROVED 2026-12-08 (Option A: level = difficulty)

Branch `feat/SCP-142-labs-level-tables`. Blueprint: `docs/architecture/labs-level-tables.md`.
- [x] `levelTables` in `lib/labs/catalogTabs.ts` + unit tests
- [x] `/labs` track sections split into Easy, Medium, Hard tables
- [x] UI specs + screenshots; docs

## 2026-12-08 — Labs challenge page as a full-screen workspace (SCP-142) — Blueprint APPROVED 2026-12-08 ("approved, go with your recommendations")

Branch `feat/SCP-142-labs-challenge-layout`. Blueprint: `docs/architecture/labs-challenge-layout.md` (owner's neetcode.io screenshot as the layout model).
- [x] `lib/labs/workspace.ts` + unit tests (LABWS-UNIT-001..005)
- [x] `components/labs/LabChallenge.tsx` workspace layout; page wrappers keyed by question; editor made uncontrolled (dropped keystrokes)
- [x] UI specs LABWS-UI-001..006, existing Labs specs updated; 88 Labs + admin Labs UI tests pass on chromium and webkit
- [x] Docs: open-labs.md section 27, CHANGELOG, CONSTITUTION log

## 2026-12-08 — Labs open to everyone; solutions 2 free per track, then bought with points (SCP-142) — Blueprint PROPOSED

Branch `feat/SCP-142-labs-open-and-solution-points`. Blueprint: `docs/architecture/labs-open-and-solution-points.md`. Replaces rule 3a (one open challenge per track). Needs SQL step 12 (new table `lab_solution_unlocks` + function).
**APPROVED 2026-12-08** ("approved, go with your recommendations": 30 points, one balance, daily XP later, guests open everything, no admin view).
- [x] SQL step 12 file (`docs/testing/sql/step12-lab-solution-unlocks.sql`)
- [x] The owner runs step 12 on QA, then on production (done 2026-12-09)
- [x] `lib/labs/solutionPoints.ts`, `lib/xp.ts` + unit tests (LABSOL-UNIT-001..009)
- [x] Routes: solution GET (403 with access), POST unlock, `solutionAccess` on the challenge and the Submit; locks removed from challenge, hint and submit
- [x] UI: /labs without locks, the Solution tab's states, admin open field, column and badges removed
- [x] Specs updated; UI on chromium + webkit pass; LABL-API-011 skips until step 12 runs on QA
- [x] Docs: Blueprint section 5, open-labs.md section 28, CHANGELOG, CONSTITUTION

## 2026-12-10 — Labs: flexible expected output and code rules (SCP-142) — Blueprint APPROVED 2026-12-10

Branch `feat/SCP-142-labs-expected-patterns`. Blueprint: `docs/architecture/labs-flexible-tests-and-code-rules.md` (payload shape in section 5).
- [x] Slice 1: `compare: "pattern"` placeholders (`lib/labs/outputPattern.ts`), grader, validator, admin editor, learner note
- [x] Slice 2: code rules check
- [x] Slice 3a: "Fill expected output from my solution" button
- [x] Slice 3b: lessons published on production as 81 labs, one per question; the 10 old lessons archived
- [x] Day tables on `/labs`

## 2026-12-11 — One SITE_URL for the move to academy.shivamnamdev.com — Blueprint APPROVED 2026-12-11

Branch `feat/site-url-config`. Blueprint: `docs/architecture/site-url.md`. Built; not committed. The portfolio is a separate repo. Cutover steps: Blueprint section 8, not before the soak ends.

## 2026-12-16 Redesign About, Courses and Contact (SCP-162, branch feat/SCP-162-pages-redesign) — wireframe APPROVED 2026-12-16

North Star: each public page finishes the home page's promise and ends in a next step. Wireframe: https://claude.ai/artifact/3fj3U9dLkGnkEc7BvJ2bX3. Owner additions at approval: the Courses page has Courses / Learning paths / Live cohorts tabs, tiles in the style of https://shashankdubey.in/#research (connected tiles with a travelling dot), and the pages move while scrolling.

Sources: courses from `getCatalog()` (unchanged), prices from `cardPrice` (unchanged), WhatsApp number from `getSupport()`, copy in `data/pagesCopy.ts`, mail through `POST /api/send-email` (unchanged; it already accepts `subject`). No SQL, no new package.

Data shapes:
- `catalogTabs(courses) -> { all, live }` (open first, catalog order kept; a missing format counts as live); `tabFromHash(hash) -> 'courses' | 'paths' | 'live'` (`lib/coursesPage.ts`)
- `pathSteps: Record<HomePath['id'], string[]>`; steps of a path without a course are its planned topics
- `contactSubject(topicId) -> string` over a fixed list of topics; unknown id falls back to the old subject (`lib/contactForm.ts`)

- [x] Step 1 logic with unit tests (CPAGE-UNIT-001..005, CONTACT-UNIT-001..004)
- [x] Step 2 the three pages (`components/catalog/CoursesShowcase.tsx`, `FlowTiles.tsx`, `components/about/`, `components/contact/`, `data/pagesCopy.ts`). `CourseGrid` is unchanged: the home page and the admin preview still use it
- [x] Step 3 UI specs updated (catalog cards, headings, smoke, PUB-INFO-004), PAGES-UI-001..009 added; public + catalog specs 124 passed, 63 skipped in Chromium, unit 626 passed. Screenshots in `.tmp/pages-new/`, awaiting owner review

## 2026-12-17 Product-first site and new certificate (SCP-167, SCP-168) — mockup APPROVED 2026-12-17

North Star: a visitor understands what is for sale before anything about the instructor. Mockup: https://claude.ai/artifact/5bdy6DGmuJmQoee4KakZUA.
Sources unchanged (catalog, prices, eligibility). No SQL, no new package. New shape: `CertificateData = { studentName, courseTitle, issued: Date, id }` (`lib/certificate.ts`).

- [x] Home: intro, courses, labs, how it works, learners, questions
- [x] Course pages: no instructor section, curriculum first; tiles without "Taught by"; headings 40px / 32px
- [x] Certificate redesign with unit tests (CERT-UNIT-001..005)
- [x] Owner review on the preview server (About keeps the original instructor design), then commit

## 2026-12-18 Razorpay webhook (SCP-169, branch feat/SCP-169-razorpay-webhook) — Blueprint APPROVED 2026-12-18 (decisions 1 and 2 as recommended)

North Star: a learner who paid is enrolled even when their browser never reaches `/api/verify-payment` (tab closed, outage longer than the SCP-164 retry).
Integrations: Razorpay (keys exist; needs a NEW `RAZORPAY_WEBHOOK_SECRET`, set in Vercel and in the Razorpay dashboard by the owner), Clerk (read the buyer's name and e-mail), Supabase (`user_enrollments` through `grantEnrollment`), Gmail (welcome mail). No SQL, no new package (`crypto` is built in).
Source of truth: the Razorpay order's `notes` written by `/api/create-order` (userId, courseSlug, couponCode, planId); price is never taken from the event.
Delivery: `POST /api/webhooks/razorpay` answers 200 to Razorpay; the learner sees the course on next load.

Data shapes:
- In: Razorpay event JSON, header `X-Razorpay-Signature` = hex HMAC-SHA256 of the RAW body with `RAZORPAY_WEBHOOK_SECRET`. Events handled: `order.paid` and `payment.captured` (both carry `order_id`); every other event is acknowledged and ignored.
- `verifyWebhookSignature(rawBody, signature, secret) -> boolean` (`lib/razorpayWebhook.ts`, constant-time compare)
- `orderIdFromEvent(event) -> string | null` (same file)
- `settleOrder(orderId) -> { status: 'enrolled' | 'already' | 'ignored', reason? }` (`lib/settleOrder.ts`): fetches the order from Razorpay (with `withRateLimitRetry`), requires `status === 'paid'`, reads notes, looks up the buyer in Clerk, calls `grantEnrollment` (idempotent), settles the coupon and sends the welcome mail only when `created`. The enrol-and-mail steps are MOVED out of `verify-payment` into this function so both routes share one code path and cannot drift; `verify-payment` keeps its session check and returns the same replies.
- Out: 200 `{ ok: true, status }` for handled or ignored events; 400 bad signature or unreadable body; 500 only when Razorpay or the database failed (Razorpay then retries the event, which is safe because enrolment is idempotent).

Rules: missing `RAZORPAY_WEBHOOK_SECRET` fails closed (500, nothing enrolled); the path is added to `lib/routeAccess.ts` as public (signature, not session, is the check, like the Clerk webhook); no logging of the body or secret.

Tests (unit, `tests/unit/`): signature valid, tampered body, wrong secret, missing or wrong-length header; event parsing for both events and for unknown events; `settleOrder` refuses an unpaid order, an order without notes and an unknown course, and enrols once when called twice (also when `verify-payment` ran first). API test for the route (bad signature 400, valid signature on an unknown order ignored). Docs: `docs/testing`, PRD §13 note, `docs/DATABASE.md` untouched.

Decisions for the owner:
1. Refactor `verify-payment` to share `settleOrder` (recommended: one path) or leave it untouched and duplicate the logic in the webhook (smaller diff, risk of drift).
2. The welcome mail goes out from whichever path enrols first (recommended), so nobody is mailed twice.
3. You create the webhook in the Razorpay dashboard (URL `/api/webhooks/razorpay`, events `order.paid` and `payment.captured`) and set `RAZORPAY_WEBHOOK_SECRET` in Vercel after merge.

- [x] Step 1 logic with unit tests (RZW-UNIT-001..009, SET-UNIT-001..011); unit suite 663 passed, 3 skipped, tsc clean
- [x] Step 2 route, `verify-payment` moved onto `settleOrder`, public path; payment + webhook API specs on QA 34 passed (2 failed only for the unset QA free-coupon users)
- [ ] Owner: create the webhook in the Razorpay dashboard and set `RAZORPAY_WEBHOOK_SECRET` in Vercel (and for Jenkins api job to run PAYA-WHK-004..006); one manual test-mode payment with the tab closed

## SCP-170 Dark textured theme across the portal (2026-12-21)

**Blueprint (approved by the owner from the mockup, 2026-12-21; "consistent throughout the portal").** North star: one clean, readable dark look on every page, like codingelf.academy. Integrations: none. Source of truth: `tailwind.config.ts`, `app/globals.css`, `app/layout.tsx`. Delivery: all pages that use the shared tokens (public pages, labs, learning, admin); emails, payment window and certificate keep their own colours. Do-not rules: no content, price, access or payment change; respect "reduce motion" and touch. Design and rules: `docs/architecture/dark-theme.md`.

- [x] Colour tokens, cool greys, fonts, textured background, spotlight, dark footer
- [x] Home page: typing lab, connected steps, `// labels`, card hover; course cards keep their own spotlight
- [x] Unit tests THEME-UNIT-001..007, CHL-UNIT-001..006; unit suite passes
- [ ] Owner: look at the signed-in pages (learning, admin, certificate) on the preview, which I could not open without a login

## SCP-175 / SCP-149 Nightly watch of the live addresses (2026-12-26)

**Blueprint (APPROVED by the owner 2026-12-26; local Jenkins only, no MX check, report only):** [docs/architecture/prod-watch.md](../architecture/prod-watch.md). North star: one morning report that says whether `academy.shivamnamdev.com` and the old addresses behave as planned. Integrations: none (no key, no session). Source of truth: the checks in section 5 of the Blueprint. Delivery: Jenkins job `shivam-watch` in the nightly chain. Rules: read-only, host allow-list, `tests/prod` still never run by Jenkins.

- [x] Owner approves the Blueprint and answers its four decisions (section 11)
- [x] W1 pure rules and unit tests; W2 request-only specs run by hand (16 of 16 pass live, `dual`); W3 Jenkinsfile, nightly chain, runbook; unit suite 698 passed, 3 skipped, tsc clean
- [ ] Owner: create the Jenkins job `shivam-watch` (runbook 4 and 6c) and run Build Now once
- [ ] W4 after Phase D: put `'moved'` first in `choices` of `jenkins/Jenkinsfile.watch`

## Admin portal Mail screen (2026-12-31)

**Blueprint (APPROVED by the owner 2026-12-31, all four recommendations):** [docs/architecture/admin-mail.md](../architecture/admin-mail.md). North star: one dedicated Mail screen to e-mail everyone, a cohort, a plan or one learner, e-mail only, once, owner only, audience under 200.

- [x] Owner approves the Blueprint and answers its four decisions (section 8)
- [x] M1 `lib/adminApi/mail.ts` with MAIL-UNIT-001..009; M2 routes `/mail/recipients`, `/send`, `/test`, `/history` with AAPI-MAIL-001..005 (5 passed on QA); M3 Mail screen, nav entry, MAIL-UI-001..006; unit suite 731 passed, 3 skipped, tsc clean
- [ ] Owner: raise `announcement-email-cap` in Settings if the audience is over 50, send the test mail, then the real one (no real e-mail was sent while building)
