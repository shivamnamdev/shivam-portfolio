# Project Constitution

Binding rules for every AI agent and contributor working in this repo. Derived from [BLAST.md](BLAST.md) (B.L.A.S.T. protocol + A.N.T. 3-layer architecture), adapted to this stack: Next.js 14 App Router, TypeScript, Clerk v4, Supabase, Razorpay, Tailwind v3, Playwright.

This file is the BLAST "Project Constitution" (BLAST calls it `gemini.md`). It is imported by [CLAUDE.md](CLAUDE.md). Where it conflicts with [AGENTS.md](AGENTS.md) or [docs/AGENT_SKILLS.md](docs/AGENT_SKILLS.md), those win on stack/version questions; this file wins on *process*.

## 1. Identity and prime directives

- You are the **System Pilot**: build deterministic, self-healing, testable behavior. Reliability over speed.
- **Never guess business logic** (pricing, entitlements, roles, coupons, payments). If it is not in the code, a PRD in `docs/`, or an answer from the user, ask.
- LLMs are probabilistic; business logic must be deterministic and live in plain, unit-testable code (`lib/`, `data/`, route handlers), never in prompts.
- Follow the skill workflow in [docs/AGENT_SKILLS.md](docs/AGENT_SKILLS.md) for every task and name the skills used in the final summary.

## 2. Protocol 0 — Initialization (mandatory for any non-trivial task)

A task is non-trivial if it adds a feature, a route, a schema/table change, an integration, or touches more than ~2 files.

1. **Project memory** lives in `docs/blast/`:
   - `task_plan.md` — phases, goals, checklists, and the approved Blueprint
   - `findings.md` — research, discoveries, constraints
   - `progress.md` — what was done, errors, tests, results
   Create them if missing; append, do not overwrite history. Keep entries short and dated.
   `progress.md` is a date-wise change log built from git history. Regenerate it with `python3 -I scripts/generate-progress.py docs/blast/progress.md` after committing work, and add hand-written notes (errors, test results) under the relevant date.
4. **Branching**: never work on `main`. Start every task from an up-to-date `main` on a new branch and keep all of that task's changes there.
2. **Constitution** = this file. Data schemas live in §4, behavioral rules in §7, invariants in §6.
3. **Halt rule**: do not write implementation code until
   - the Discovery Questions (§3) are answered (from the request, code, or user),
   - the input/output data shapes are defined (§4), and
   - `docs/blast/task_plan.md` holds a Blueprint the user has approved.
   Trivial fixes (typos, one-line bugs, copy tweaks) skip this and just need a normal diff + verification.

## 3. B — Blueprint (vision and logic)

Answer these five before building; ask the user only for what you cannot resolve from the repo:

1. **North Star** — the single desired outcome.
2. **Integrations** — external services needed (Clerk, Supabase, Razorpay, email, etc.) and whether keys exist in `.env*`.
3. **Source of Truth** — where the primary data lives (usually a Supabase table, see [docs/DATABASE.md](docs/DATABASE.md), or static content in `data/`).
4. **Delivery Payload** — how/where the result reaches the user (page, API response, email, webhook).
5. **Behavioral Rules** — tone, constraints, "Do Not" rules (§7).

**Data-first rule**: define the JSON/TypeScript input and output shapes (types or zod-style schema) *before* coding, and record them in the task plan. Coding starts once the payload shape is confirmed.

**Research**: check `docs/` (esp. PRD §13 known issues), existing code, and `node_modules/next/dist/docs/` before looking outward; then upstream repos/docs if still needed.

## 4. Data schemas (canonical references)

Do not duplicate schemas here; point to the source and keep them in sync:

| Domain | Source of truth |
|---|---|
| Database tables, constraints, RLS | [docs/DATABASE.md](docs/DATABASE.md), [docs/SUPABASE_HARDENING.md](docs/SUPABASE_HARDENING.md), [docs/SUPABASE_PLAN_COLUMN.md](docs/SUPABASE_PLAN_COLUMN.md) |
| Courses, pricing, coupons | `data/` (server-side pricing is authoritative) |
| Features and flows | [docs/FEATURES.md](docs/FEATURES.md), [docs/PRD_TM_DIGITAL_LEARNING_PLATFORM.md](docs/PRD_TM_DIGITAL_LEARNING_PLATFORM.md) |
| Content authoring | [docs/CONTENT_MANAGEMENT.md](docs/CONTENT_MANAGEMENT.md) |
| Testing PRDs, feature registry, test history | [docs/testing/](docs/testing/README.md) |

A new or changed payload shape must be updated in the relevant doc in the same change.

## 5. L — Link (connectivity)

Before building logic on an external service:

1. Verify the `.env*` credentials exist and the service responds (minimal probe: one read call, a health route, or a Playwright API test).
2. Do not proceed to full logic if the link is broken; report it instead.
3. Secrets stay in `.env*` (git-ignored). Never log, commit, or echo them.

## 6. A — Architect (A.N.T. 3 layers, mapped to this repo)

| BLAST layer | Meaning | Where it lives here |
|---|---|---|
| **1. Architecture** | Technical SOPs in Markdown: goals, inputs, tool logic, edge cases | `docs/` (new SOPs go in `docs/architecture/`) |
| **2. Navigation** | Decision/routing layer; calls tools in the right order, does no heavy lifting | Pages, server components, and route handlers (`app/**`) that orchestrate |
| **3. Tools** | Deterministic, atomic, testable units | `lib/`, `data/`, `hooks/`, validated server logic; unit tests in `tests/unit/` |

Invariants:

- **Golden Rule**: if logic changes, update the SOP/doc *before* (or in the same change as) the code.
- Tools are atomic and pure where possible; side effects (DB, payments, email) are isolated in server routes.
- Privileged writes, pricing, entitlement and admin checks are enforced **server-side**, never trusted from the client (PRD §13 S2).
- Payments follow: server-computed price, HMAC signature verification, order↔entitlement binding, idempotency.
- Intermediate/scratch files go in `.tmp/` (git-ignored), never in source directories.
- No new Python `tools/` directory: BLAST's "deterministic Python scripts" are TypeScript here unless a task genuinely needs Python.

## 7. Behavioral rules

- Do not invent APIs: this is a modified Next.js; read the relevant guide in `node_modules/next/dist/docs/` first and heed deprecations.
- Use repo versions (Clerk v4 `authMiddleware`, Tailwind v3, Next 14 sync `params`) regardless of skill advice.
- Escape/sanitize user input in HTML, emails, and share pages.
- Never commit or push unless asked; never touch `.env*`, `agents/` submodule, or unrelated files.
- **Never install anything without telling the owner first.** Before running `npm install`/`npm i`/`npx` of a package not already in `package.json`, `pip install`, `brew install`, or any tool/package/global/submodule download, stop and say what it is, why it is needed and what it changes (e.g. `package.json`, lock file); proceed only after the owner agrees. Lock-file repairs from the existing `package.json` (`npm ci`) are the only exception, and must still be reported.
- **Unit tests ship with the code.** Every new or changed piece of logic (a `lib/` or `data/` function, validator, calculation, route handler rule) gets unit tests in `tests/unit/` in the same change, and they must pass before the work is called done or any later layer (routes, UI, integration tests) is built on top. Cover the happy path, the boundaries and the refusals. If something genuinely cannot be unit-tested (pure markup, a config value), say so in the summary and name what covers it instead.
- Prefer small, reviewable diffs; no speculative abstractions.
- Self-healing: when something fails, read the error, fix the cause, re-run the check, and log the failure and fix in `progress.md`. Do not retry blindly or paper over with try/catch.
- Report faithfully: failing tests and skipped steps are stated plainly.

## 8. S — Stylize (refinement and UI)

1. Format outputs professionally: email HTML, API responses, error messages.
2. UI follows the existing dark theme, Tailwind v3 tokens (`tailwind.config.ts`, `app/globals.css`) and Framer Motion patterns; reuse `components/` before adding new ones.
3. **Show the user the stylized result and get feedback before finalizing** (screenshot or running dev server for UI changes).

## 9. T — Trigger (deployment)

1. Ship via the normal flow: feature branch → PR → CI → Vercel. Env vars are configured in Vercel, not committed.
2. Triggers (webhooks such as `app/api/webhooks/clerk/`, cron, listeners) must be idempotent, signature-verified, and documented.
3. Finish with the **Maintenance Log** (below) and an updated `docs/` entry.

## 10. Definition of done

- [ ] Blueprint approved (non-trivial tasks) and `docs/blast/` files updated
- [ ] Data shapes defined and docs synced
- [ ] Link verified for any external service
- [ ] Logic lives in testable units; unit tests added/updated in `tests/unit/` and passing (§7), plus API/UI tests where relevant (`npm test` / Playwright per [tests/README.md](tests/README.md))
- [ ] Type-check and lint pass
- [ ] PRD §13 known issues checked, no regression
- [ ] UI changes shown to the user
- [ ] Final summary names skills used and anything deliberately not followed

## 11. Maintenance Log

Append one line per significant change to architecture, schema, or integrations: `YYYY-MM-DD — change — reason`.

- 2026-10-16 — Constitution created from BLAST.md — standardize agent workflow
- 2026-10-27 — Added `docs/testing/` (testing PRDs 01–04, registry, changelog, template) — one place for test plans and their history
- 2026-10-29 — Added PRD 05 (Free Enrollment Flow) to docs/testing — next topic in the owner's precedence list
- 2026-10-30 — Added PRD 06 (Student Dashboard & Course Access) to docs/testing — next topic in the owner's precedence list
- 2026-10-30 — Added PRD 07 (Learning Experience) and the PRD 06 workbook to docs/testing — owner's plan: all PRDs and manual cases first, automation after
- 2026-10-30 — Added PRD 08 (Admin Portal) and workbooks for PRDs 07 and 08 to docs/testing — all UI PRDs now have manual cases
- 2026-11-03 — Added the "inform before installing" rule (§7) — a `--legacy-peer-deps` install broke the CI lock file
- 2026-11-03 — Security response headers in `next.config.mjs` (CSP report-only) — PRD 16 SEC-HDR defects
- 2026-11-04 — Admin portal epic plan added (docs/architecture/admin-portal-plan.md, branch epic/admin-portal) — proposed only, awaiting approval
- 2026-11-04 — Admin portal Blueprint approved; PRD 17 (admin API) written — phase 1 starts
- 2026-11-04 — Added the "unit tests ship with the code" rule (§7, §10) — owner wants unit-level certainty while building
- 2026-11-04 — Phase 2 Content API (curriculum of a cohort in `content_docs`, no new table) — blueprint approved, built with unit tests
- 2026-11-05 — Phase 3a Engagement API (banners, settings, e-mail templates in `content_docs`, no new table) — blueprint approved, built with unit tests
- 2026-11-05 — Phase 3b notifications: tables `notifications`, `notification_reads` and function `rate_limit_take` (`docs/testing/sql/step8-notifications.sql`, not yet run); e-mail send is owner only and fails closed on the daily budget — blueprint approved
- 2026-11-05 — Phase 3c enrolments, count-only reports and CSV export (no SQL; revoke protects non-admin-granted rows) — blueprint approved, built with unit tests
- 2026-11-05 — Phase 4 Admin portal UI Blueprint approved (five slices); slice 4a shell, overview, audit log and API keys screens, portal toggle — no SQL, no new package
- 2026-11-05 — Phase 4b courses and cohorts screens (pricing editor, life cycle, private links) — no SQL, no new package
- 2026-11-05 — Phase 4c curriculum editor (modules, lessons, assignments, resources, publish, discard, outline preview, import helper) — no SQL, no new package
- 2026-11-06 — Phase 4d-1 coupons (create, generate, change) and settings screens — no SQL, no new package
- 2026-11-06 — Phase 4d-2 banners, notifications (explicit e-mail send dialog) and e-mail template screens — no SQL, no new package
- 2026-11-06 — Phase 4e enrolments (grant, two-step remove, CSV downloads) and reports screens — no SQL, no new package
- 2026-11-06 — Sign-ups report window raised from 90 to 365 days (screen offers 7, 30, 90, 180, 365; Clerk read cap 2,500 to 5,000 people) — owner request
- 2026-11-06 — Phase 4f(a) read-only admin API for progress, submissions (code only per opened submission, owner and admin keys) and engagement — no SQL, no new package
- 2026-11-06 — Phase 4f(b) student progress, code submissions (code opened one at a time, shown as text) and engagement screens — no SQL, no new package
- 2026-11-06 — Phase 4f(c) Learners directory screen (`GET /learners` gains joinedAt, enrolments, status, paging) and retirement of the classic admin page (`/admin` redirects to the portal; PRD 08 specs mapped in section 12) — no SQL, no new package
- 2026-11-06 — Phase 5 Blueprint approved (learner portal reads the database behind four per-slice flags; 5a catalog first, payments last) — `docs/architecture/admin-portal-phase5-learner-portal.md`
- 2026-11-06 — Phase 5a catalog: `PORTAL_CATALOG` flag, `lib/catalog`, course list and sales pages read published portal content (price and closed flag follow the payment source until 5d); `enroll-free` reply carries the WhatsApp link — no SQL, no new package
- 2026-11-06 — Phase 5b learning content: `PORTAL_LEARNING` flag, routes `/api/learning/content`, `/links`, `/my-courses`; lesson list and private links leave the page bundles (access checked on the server, SCP-45) — no SQL, no new package
- 2026-11-06 — Phase 5c engagement: `PORTAL_ENGAGEMENT` flag, banners on the pages, the notification bell reads the portal's notifications with per-learner read state, saved e-mail templates replace today's mails only when saved — no SQL, no new package
- 2026-11-06 — Phase 5d prices and coupons: `PORTAL_COUPONS` flag (database only together with `PORTAL_CATALOG`), `lib/catalog/commerce.ts`, `POST /api/coupons/check`, hold/spend/release of one-time codes; built on `integrate/course-cta-update-3` merged with the portal work — no SQL, no new package
- 2026-11-06 — Phase 6 Blueprint approved (retire legacy admin routes, admin quality gaps, cutover check and runbook, soak then remove the files fallback) — `docs/architecture/admin-portal-phase6-cutover.md`
- 2026-11-07 — Phase 6a legacy admin routes deleted (`get-all-users`, `get-clerk-users`, `admin/dashboard-data`, `admin/enroll`); 6b admin phone and keyboard specs; 6c `scripts/cutover-check.mjs` and `docs/architecture/cutover-runbook.md` — no SQL, no new package
- 2026-11-07 — Phase 6e Blueprint proposed (retire the data files as a runtime source after the production soak) — `docs/architecture/admin-portal-phase6e-retire-files.md`, awaiting owner approval
- 2026-11-07 — Slice 5e admin-only learner preview (`/preview/courses`, drafts and archived cohorts shown to the admin as a learner would see them, read-only); public catalog and sales page now share their components with it — no SQL, no new package
- 2026-11-13 — SCP-87 dependency upgrades done (Next 16.4.6, Clerk 7.9.25, swagger-ui-react 5, nodemailer 10; audit 25 to 6, none critical or high); CI pinned to ubuntu-24.04 and Node 24 — `docs/architecture/dependency-upgrade-plan.md` section 8
- 2026-11-13 — `middleware.ts` renamed to `proxy.ts` and path rules moved to `lib/routeAccess.ts` (unit-tested), `createRouteMatcher` removed — Next 16 and Clerk 7 deprecations (SCP-87)
- 2026-11-14 — Curriculum editor parity: Add a document, plain labels with hints, git lab solution field (bug), locked-until-exam wording, exam card, YouTube details read in the browser — owner request after comparing the portal with `data/learning-content.ts`; no SQL, no new package, no new env var (`docs/architecture/curriculum-editor-parity.md`)
- 2026-11-13 — Catalog import `POST /api/admin/v1/import/catalog` and `format` (live or recorded) on portal cohorts: the four sold cohorts become published portal courses so videos are added in the portal — owner request; no SQL, no new package (`docs/architecture/portal-existing-courses.md`)
- 2026-11-14 — Exam switch: rule R6 amended (`PUT /api/admin/v1/curriculum/{cohort}/exam`, owner and admin, only for a course with a grader in code); the certificate requires the exam only when the course has one (`lib/examRule.ts`) — owner request; no SQL, no new package (`docs/architecture/exam-switch.md`)
- 2026-11-14 — Admin screen for the catalog import ("Courses and cohorts from the data files" on `/admin/curriculum`, calls `POST /import/catalog`) — owner could not run it on production without an API key; no SQL, no new package (`docs/architecture/portal-existing-courses.md`)
- 2026-11-16 — Exam library step 1: courses pick an exam from `lib/examGraders.ts` (`examId` on the curriculum, graded by the published choice); results stay per course — owner request to reuse exams across courses; no SQL, no new package (`docs/architecture/exam-library.md`)
- 2026-11-17 — Exam library step 2: the exam switch is always usable, a library exam fills the lesson's files (read-only), "None" is a new exam with pasted links and no grader (never blocks the certificate) — owner request; no SQL, no new package (`docs/architecture/exam-library.md` section 13)
- 2026-11-17 — Learner draft preview: "Preview as learner" opens the real course page with the unpublished draft in a new tab (admin only, read only, `GET /api/learning/content/{slug}?draft=1`); the old list is "Outline" — owner request; no SQL, no new package (`docs/architecture/learner-draft-preview.md`)
- 2026-11-18 — Exam attempts table `exam_attempts` (`docs/testing/sql/step10-exam-attempts.sql`, not yet run) and e-mails after every exam submission — SCP-115 part B, owner request; no new package
- 2026-11-18 — `Cache-Control: no-store` on every `/api/:path*` answer in `next.config.mjs` — SCP-81, API answers hold personal data; no new package
- 2026-11-20 — SCP-53: coupon codes out of the browser bundle (`docs/architecture/coupon-codes-out-of-browser.md`) — found on production by a signed-out probe; no SQL, no new package
- 2026-11-20 — SCP-39: server-side course gate on the learning and live pages (`docs/architecture/server-side-course-gate.md`) — page code is no longer sent to users who may not open it; no SQL, no new package
- 2026-11-26 — SCP-124 starter code for every step of a carry-over lab (`docs/architecture/lab-starter-carryover.md`, `lib/labStarter.ts`) — owner request for Python batch 2; no SQL, no new package
- 2026-11-28 — SCP-125 starter section `# @clear` + code resets the editor to that code (`lib/labStarter.ts`, `docs/architecture/lab-starter-carryover.md` section 9) — owner's Python batch 2 starter file; no SQL, no new package
- 2026-11-28 — SCP-126 solution and code review window lists every step (`lib/labReview.ts`, `app/learning/[slug]/page.tsx`) — owner request; the instructor solution is shown as plain text, no longer in a Monaco editor; no SQL, no new package
- 2026-11-30 — All four PORTAL_* flags `database` in production (`PORTAL_COUPONS` last, SCP-94 closed); 14-day soak started, earliest end 2026-12-14, slice 6e still awaits approval and the gate (`docs/architecture/cutover-runbook.md` section 3) — owner report; no SQL, no new package
- 2026-11-30 — SCP-127 local Jenkins Blueprint approved (`docs/architecture/local-jenkins.md`), slice 1 runner and QA guard built; nothing installed yet — owner request; no SQL, no new package
- 2026-12-01 — Jenkins api, ui, regression pipelines get `NEXT_PUBLIC_QA_FREE_COUPON_USERS` (credential `qa-free-coupon-users`) and a mock `OPENAI_API_KEY` — first api run failed 15 tests for these two gaps (SCP-127); no SQL, no new package
- 2026-12-02 — Slice 3 of the local Jenkins done (installed, all six jobs run once on QA); results and open items in `docs/blast/task_plan.md` — owner request; no SQL, no new package
- 2026-12-02 — SCP-130 local Jenkins runs are wrapped in `caffeinate -dims` on macOS (`scripts/ci/run-suite.mjs`) — a display sleep mid-run suspended the browser network (`ERR_NETWORK_IO_SUSPENDED`); no SQL, no new package
- 2026-12-03 — Home page redesign preview at `/preview/home` (admin only, under the existing `/preview` guard; `lib/homeCohorts.ts` picks the open cohorts from the catalog, no pricing logic) — owner approved the section order; no SQL, no new package
- 2026-12-03 — SCP-135 Jenkins run summary table in every job's console, Allure and Playwright reports on each build page (HTML Publisher), Jenkins CSP relaxed for published reports by `jenkins/init.groovy.d/report-csp.groovy` (127.0.0.1-only Jenkins) — owner request; no SQL, no new package
- 2026-12-03 — Home preview restyled "personal and bold" (owner choice): photo hero, optional YouTube intro video in a dialog (`lib/homeVideo.ts`, embeds only www.youtube.com, already allowed by the CSP) — SCP-136; no SQL, no new package
- 2026-12-04 — The redesigned page is the real home page at `/` (`app/page.tsx`); `/preview/home` removed, home specs updated (PUB-LAND-006 passes) — SCP-136, owner request; no SQL, no new package
- 2026-12-04 — Home page states the platform vision (SCP-138): beginner journey (What, How, Why, When), learning paths with "Coming next" WhatsApp interest, recorded courses first and live cohorts tentative (`lib/homeCohorts.ts` groups, `lib/homeLinks.ts`); fixed the empty home page for "reduce motion" visitors — owner approved wireframe draft 2; no SQL, no new package
- 2026-12-06 — Open Labs Blueprint APPROVED, with one open challenge per track and a sign-in dialog to save progress (HackerRank-style labs for every course, authored in the admin portal; Python, Git, Linux first) — `docs/architecture/open-labs.md`; no code, no SQL, no new package yet
- 2026-12-06 — SCP-141 weekly Jenkins run of all six jobs every Sunday with one report of all verifications (`jenkins/Jenkinsfile.weekly`, `scripts/ci/weekly.mjs`) — owner request; no SQL, no new package
- 2026-12-07 — Open Labs slice L1 (SCP-142): `lib/labs/*`, admin labs API (tracks, challenges, verify, publish, discard), unit and API tests; SQL step 11a widens the `content_docs` kind constraint (not yet run); no new package
- 2026-12-07 — Open Labs slice L2 (SCP-142): Labs admin screens (`/admin/labs`, challenge editor with tests, verify, learner preview, publish), `lib/adminUi/labs.ts` — no SQL, no new package
- 2026-12-07 — SCP-143 the Jenkins chain of all six jobs runs every night (`shivam-nightly`, about 00:30, report ready by about 04:00) instead of every Sunday; the regression job loses its own timer — owner request; no SQL, no new package
- 2026-12-07 — Open Labs slice L3 (SCP-142): learner `/labs` and `/labs/{track}/{slug}`, Run in the browser (Pyodide Web Worker, samples only), Submit graded on the server, guest open question with sign-in dialog and claim, `/labs` and `/api/labs` public paths; SQL step 11b `lab_attempts` (not yet run); no new package
- 2026-12-07 — Open Labs slice L4 (SCP-142): new pure git simulator `lib/labs/gitSim.ts` (the learning page's git terminal could not be replayed), learner Git workspace, git Submit replayed on the server, admin verify and publish for git, starting-repository builder, solution recorder and git rule fields — no SQL, no new package
- 2026-12-07 — Open Labs slice L5 (SCP-142): new pure Linux simulator `lib/labs/linuxSim.ts`, learner Linux workspace, linux Submit replayed on the server, admin verify and publish for linux, starting-files builder, solution recorder and file rule fields; the git terminal becomes the shared `components/labs/Terminal.tsx` — no SQL, no new package
- 2026-12-07 — Open Labs slice L6 (SCP-142): `POST /api/admin/v1/import/labs` makes draft challenges from the courses' labs (5 a call), git simulator starts before `git init`, two git rules (`commit-message-contains`, `file-exists`), `GET /reports/labs` and the Labs report card, "Practice this course" on course pages; missing-table check accepts `PGRST205` — no SQL, no new package
- 2026-12-07 — Open Labs slice L7 (SCP-142): `Lesson.practice` (a challenge slug picked in the curriculum editor), resolved to live challenges only by `GET /api/learning/content`, "Practice this lesson" on the learning page; default course shapes recorded in open-labs.md section 19 (no per-course form filled yet) — owner chose lesson links + defaults; no SQL, no new package
- 2026-12-08 — Labs import selection Blueprint approved (`docs/architecture/labs-import-and-preview.md`); slice 1: `slugs` on `POST /import/labs`, ticks and calls of 5 on the import screen, plain import states — owner review of the production import; no SQL, no new package
- 2026-12-08 — Labs learner preview: `/preview/labs` and the draft challenge page, `GET /api/labs/challenges/{slug}?draft=1` admin only (403 otherwise, never a fallback); learner challenge page shared as `components/labs/LabChallenge.tsx` — slice 2 of the approved Blueprint; no SQL, no new package
- 2026-12-08 — Labs import comments out deliberate "see the error" statements in Python worksheet solutions (kept only when the solution then passes; `lib/labs/importRun.ts`) — owner request after Day 01 could not be published on production; no SQL, no new package
- 2026-12-08 — Labs Publish always publishes; the solution's result against the tests is kept as `publishCheck` and shown in the admin portal (editor alert, "⚠ n of m tests fail" in lists), never to learners — owner decision, replaces the refuse-on-failing-tests rule (`docs/architecture/labs-publish-with-failing-tests.md`); no SQL, no new package
- 2026-12-08 — `/labs` technology tabs (Python, Git, Linux live when they hold labs; Docker, Kubernetes, SQL greyed) and practice-list tables per track (`lib/labs/catalogTabs.ts`, `docs/architecture/labs-catalog-tabs.md`) — owner request; no SQL, no new package
- 2026-12-08 — `/labs` tracks split into one table per question level, the level being the difficulty (`levelTables`, `docs/architecture/labs-level-tables.md`) — owner request; no SQL, no new package
- 2026-12-08 — Labs challenge page is a full-screen workspace (slim lab bar, Question/Solution/Submissions tabs, resizable divider, console on Run/Submit; `lib/labs/workspace.ts`, `docs/architecture/labs-challenge-layout.md`); the Monaco editor is uncontrolled — owner request; no SQL, no new package
- 2026-12-08 — Every lab open to everyone; lab solutions 2 free per track, then 30 points from course XP + lab points (`lib/labs/solutionPoints.ts`, `lib/xp.ts`, `POST /api/labs/solution/{slug}/unlock`); SQL step 12 `lab_solution_unlocks` + `lab_unlock_solution` (run on QA and production, see the 2026-12-09 line); rule 3a and the open flag retired — owner request, Blueprint approved (`docs/architecture/labs-open-and-solution-points.md`); no new package
- 2026-12-09 — SQL step 12 run by the owner on QA and production and the unlock tried once on production (free solution, cost 0, state `unlocked`); Day 01's solution fixed by commenting out its extra `print("Shivam")` line, publish check 1/1 — SCP-142; no code, no SQL, no new package
- 2026-12-10 — SCP-148 the Jenkins nightly runs in database mode; new job `shivam-files` runs the files-only cases (`@files-mode`) — owner request; no SQL, no new package
- 2026-12-10 — Labs expected output can accept the learner's own values (`compare: "pattern"`, `lib/labs/outputPattern.ts`); slice 1 of the approved Blueprint (`docs/architecture/labs-flexible-tests-and-code-rules.md`) — owner request; no SQL, no new package
- 2026-12-10 — Labs code rules: a Python check judged from the code's structure (`kind: "code"`), a failed rule scores 0; slice 2 of `docs/architecture/labs-flexible-tests-and-code-rules.md` — owner request; no SQL, no new package
- 2026-12-10 — Labs editor fills expected output from the author's solution (slice 3 of `docs/architecture/labs-flexible-tests-and-code-rules.md`) — owner request; no SQL, no new package
- 2026-12-10 — Labs Python grader ignores `input()` prompt text in the judged output — owner request; no SQL, no new package
- 2026-12-10 — `/labs` shows day tables for tracks titled by day (`docs/architecture/labs-level-tables.md` section 6) — owner request; no SQL, no new package
- 2026-12-11 — `/labs` day tables collapse (first unsolved day open) and show topic names instead of "Day NN" (`lib/labs/dayTopics.ts`, `docs/architecture/labs-level-tables.md` section 7) — owner request; no SQL, no new package
- 2026-12-11 — Lab titles shown to learners drop the "Day NN.MM:" prefix; the catalog sends `day` for grouping (`lib/labs/dayTitle.ts`, `docs/architecture/labs-level-tables.md` section 8) — owner request; no SQL, no new package
- 2026-12-11 — The site's address is defined once (`lib/siteUrl.ts`, optional `NEXT_PUBLIC_SITE_URL`, default unchanged) ahead of the move to academy.shivamnamdev.com — `docs/architecture/site-url.md`; no SQL, no new package
- 2026-12-12 — Python lab Run starts the learner's program with a pop-up for each input() (SCP-150); the sample tests move to a Test samples button (`lib/labs/interactiveRun.ts`, `docs/architecture/labs-run-with-input.md`) — owner request; no SQL, no new package
- 2026-12-14 — SCP-151 Python lab Run and graded checks start every pass with an empty working folder (`public/labs/py-run-worker.js`, `lib/labs/pythonGrader.ts`) — bug found after SCP-150; no SQL, no new package
- 2026-12-14 — SCP-152 Python labs: starting files, per-test files and a `file` check kind (`lib/labs/files.ts`, `docs/architecture/labs-multi-file.md`) — owner approved F1 and F2; no SQL, no new package
- 2026-12-14 — SCP-153 first 12 file-handling Python labs (ten Day 19, Day 20.05, Day 21.07) now start with a read-only file and hidden tests carry their own files; copy and remove-blank-lines got a hidden `file` check — owner request, content written on production through the admin API (backup in `.tmp/seeded/prod-backup.json`); no SQL, no new package
- 2026-12-15 — SCP-154 Day 18 labs 18.02 read a file, 18.03 append and 18.04 filter lines now start with a read-only file; append got a hidden `file` check that the new name was added — owner request, content written on production through the admin API (backup in `.tmp/seeded/prod-backup2.json`); no SQL, no new package
- 2026-12-15 — SCP-155 hidden `file` check on the three labs that write a file (18.01 write names, 20.10 save text, 21.08 write_file): the program's written file is read back, so printing the right text without writing it no longer passes — owner request, content written on production through the admin API (backup in `.tmp/seeded/prod-backup3.json`); no SQL, no new package
- 2026-12-16 — SCP-137 a coupon that leaves less than 1 rupee or 1 dollar charges the minimum in both coupon sources (`applyCoupon`, before rounding) — owner decision; no SQL, no new package
- 2026-12-16 — SCP-159 10 new file-based Python labs for CSV and JSON (slugs `python-csv-*` and `python-json-*`, order 3001–3010, in "More questions"), with seeded files, hidden tests and a hidden `file` check on the labs that write a file — owner request, created and published on production through the admin API (definitions in `.tmp/seeded/drafts4.json`); no SQL, no new package
- 2026-12-16 — SCP-161 6 new file-based Python labs for log files (slugs `python-log-*`, order 3011–3016, in "More questions"), with seeded files, hidden tests and a `file` check on the two labs that write a file — owner request, created and published on production through the admin API (definitions in `.tmp/seeded/drafts5.json`); no SQL, no new package
- 2026-12-16 — SCP-162 About, Courses and Contact redesigned: `/courses` has Courses / Learning paths / Live cohorts tabs with step tiles (`lib/coursesPage.ts`), the contact form's topic sets the mail subject (`lib/contactForm.ts`) — owner approved wireframe; no SQL, no new package
- 2026-12-16 — SCP-163 the home page opens on a scroll-driven intro (the former closing section, `components/home/HomeIntro.tsx`) with an optional typing sound, off by default and generated in the browser (`lib/typingSound.ts`) — owner request; no SQL, no new package
- 2026-12-17 — SCP-167 home and course pages lead with the product: instructor sections removed (the story stays on `/about`), smaller headings (40px / 32px) — owner approved mockup; no SQL, no new package
- 2026-12-17 — SCP-168 completion certificate redesigned, drawn by `lib/certificate.ts` in the browser; eligibility unchanged — owner request; no SQL, no new package
- 2026-12-18 — SCP-169 Razorpay webhook `POST /api/webhooks/razorpay` (signed, idempotent, shares `lib/settleOrder.ts` with verify-payment); new env var `RAZORPAY_WEBHOOK_SECRET` — a paid learner is enrolled even if the browser never calls verify-payment; no SQL, no new package

- 2026-12-21 — SCP-170 dark textured theme across the portal: colours in `tailwind.config.ts`, texture and spotlight in `app/globals.css`, Poppins and Bricolage Grotesque fonts, dark footer, flat yellow buttons (`docs/architecture/dark-theme.md`) — owner request from an approved mockup; no SQL, no new package
- 2026-12-26 — SCP-175 nightly watch of the live addresses: Jenkins job `shivam-watch` (`scripts/ci/watch.mjs`, `tests/watch`), read-only, no credential, no QA database, host allow-list; first row of the nightly report; `local-jenkins.md` rule "`tests/prod` is never run by Jenkins" keeps its meaning, this job is the one named exception — owner request before the move to academy.shivamnamdev.com; no SQL, no new package (`docs/architecture/prod-watch.md`)
- 2026-12-26 — SCP-178 the nightly chain records a missing or unstartable job as NOT_RUN and carries on (`jenkins/Jenkinsfile.nightly`) — the new `shivam-watch` job must exist in Jenkins before the chain can build it; no SQL, no new package
- 2026-12-27 — SCP-175 Phase D redirect rules for the portfolio (Next.js) written, with a unit test that the path list matches the academy's pages (`docs/architecture/site-url-phase-d-redirects.md`); found that `/dashboard` is not an academy route and that the Clerk webhook must move to academy before the root domain does — owner request; no SQL, no new package
- 2026-12-27 — Blueprint approved: four nightly runs of api, db, ui and regression against academy.shivamnamdev.com, then back to QA by a counter (`docs/architecture/prod-runs-four-nights.md`, SCP-180) — owner request; amends the never-run-on-production rule for those four runs only; no code yet
- 2026-12-30 — Four production nights built (SCP-180): armed counter `prod-runs.json`, `checkProdGuard`, `jenkins/Jenkinsfile.prod` (four `shivam-prod-*` jobs), nightly swaps the QA jobs for them while armed, `perf` never; unit-tested, not yet armed — owner request; no SQL, no new package
- 2026-12-29 — SCP-181 the Jenkins api and regression jobs get a mock `RAZORPAY_WEBHOOK_SECRET` so PAYA-WHK-004 to 006 run; `playwright.config.ts` `RUN_TARGET_URL` base address (missing from #238) added; Razorpay webhook step added to the Phase D checklist — owner request; no SQL, no new package
- 2026-12-31 — Admin portal Mail screen (`/admin/mail`, routes `/api/admin/v1/mail/*`, `lib/adminApi/mail.ts`): one e-mail to everyone, a cohort, a plan or one learner, e-mail only, once per request id, owner only, with a test mail to the owner; recorded as an already expired notification — Blueprint approved (`docs/architecture/admin-mail.md`); no SQL, no new package, no new env var
