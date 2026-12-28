# Local Jenkins: runbook (SCP-127)

Design and decisions: [local-jenkins.md](local-jenkins.md). Status: slices 1 and 2 are in the repo; **Jenkins itself is not installed yet** (slice 3, done together with the owner).

## 1. What runs
| Job (name it like this) | Script path | Runs | Trigger |
|---|---|---|---|
| shivam-unit | `jenkins/Jenkinsfile.unit` | `tests/unit` | manual |
| shivam-api | `jenkins/Jenkinsfile.api` | `tests/api` | manual |
| shivam-db | `jenkins/Jenkinsfile.db` | `tests/db` | manual |
| shivam-ui | `jenkins/Jenkinsfile.ui` | `tests/ui` (Chromium) | manual |
| shivam-regression | `jenkins/Jenkinsfile.regression` | every `@regression` spec in unit, api, db, ui | manual, and every night through `shivam-nightly` |
| shivam-perf | `jenkins/Jenkinsfile.perf` | budget specs on the dev server, then the production-build cases (`next build`, `next start` on 3101) | manual |
| shivam-files | `jenkins/Jenkinsfile.files` | the `@files-mode` cases of api and ui (they only run with the `PORTAL_*` flags on files) | manual, and every night through `shivam-nightly` |
| shivam-watch | `jenkins/Jenkinsfile.watch` | read-only checks of the live addresses (`scripts/ci/watch.mjs`, `tests/watch`): no QA database, no credential, no lock (SCP-175, [prod-watch.md](prod-watch.md)) | manual, and first in the nightly chain |
| shivam-nightly | `jenkins/Jenkinsfile.nightly` | starts `shivam-watch`, then the seven jobs above one after another (database mode, `shivam-files` in files mode), then builds the nightly report | every night (`H(30-59) 0 * * *`, about 00:30-01:00) and manual |

Each job has one parameter, `PORTAL_MODE` (`files` or `database`): `database` sets the four `PORTAL_*` flags for the run, as in the cutover rehearsal. The same command works by hand: `node scripts/ci/run-suite.mjs api --dry-run` prints it; without `--dry-run` it runs it (with the QA variables set in your shell).

## 2. Install (slice 3, with the owner; nothing is installed before your yes)
1. `brew info jenkins-lts` is read first and its dependencies and service name are told to you.
2. `brew install jenkins-lts`, then start the service. Jenkins must listen on `127.0.0.1:8080` only; the exact setting is checked against `brew info` at install time.
3. Open `http://127.0.0.1:8080`, unlock with the initial admin password, install the plugins listed in `jenkins/plugins.txt` (Manage Jenkins > Plugins), create your admin user.
4. The service runs as your macOS user, so it finds Node (`/opt/homebrew/bin`) and the Playwright browsers you already have. The Jenkinsfiles put `/opt/homebrew/bin` and `/usr/local/bin` on the PATH.

## 3. Credentials (you type these in Jenkins; the agent never sees them)
Manage Jenkins > Credentials > System > Global > Add Credentials, kind **Secret text**, with exactly these IDs. Use the **QA** project and the Clerk test instance and Razorpay test keys.

| Credential ID | Becomes the variable |
|---|---|
| `qa-clerk-publishable-key` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` |
| `qa-clerk-secret-key` | `CLERK_SECRET_KEY` |
| `qa-clerk-webhook-secret` | `CLERK_WEBHOOK_SECRET` |
| `qa-admin-api-key` | `ADMIN_API_KEY` |
| `qa-supabase-url` | `NEXT_PUBLIC_SUPABASE_URL` |
| `qa-supabase-anon-key` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `qa-supabase-service-role-key` | `SUPABASE_SERVICE_ROLE_KEY` |
| `qa-razorpay-key-id` | `RAZORPAY_KEY_ID` |
| `qa-razorpay-key-secret` | `RAZORPAY_KEY_SECRET` |
| `qa-expected-supabase-url` | `EXPECTED_QA_SUPABASE_URL` (the same URL as `qa-supabase-url`; the guard compares the two and refuses to run when they differ or when `PROD_URL` is set) |
| `qa-free-coupon-users` | `NEXT_PUBLIC_QA_FREE_COUPON_USERS` (comma separated Clerk ids of the QA accounts that may use the `QA100` coupon: `edu` and `mavish`, see `docs/testing/TEST_DATA.md`; used by api, ui and regression) |

The unit job needs none of them. Some specs skip when an optional variable is missing (for example `NEXT_PUBLIC_QA_FREE_COUPON_USERS`, `GMAIL_USER`, `NEXT_PUBLIC_YOUTUBE_API_KEY`); if a run shows such a skip you want to remove, add a credential and extend the `withCredentials` list in the Jenkinsfiles.

## 4. Create the jobs
New Item > **Pipeline** > name from the table > Pipeline > Definition **Pipeline script from SCM** > SCM **Git** > Repository URL `https://github.com/shivamnamdev/shivam-portfolio.git` (the repo is public; do not use a `file://` path, Jenkins refuses local checkouts unless a security property is switched on) > Branch `*/main` (or the branch under test) > Script Path from the table. A job only sees code that is **pushed to GitHub** on that branch.

## 5. Lock plugin resource
Manage Jenkins > Lockable Resources > add a resource named `qa-database`. All jobs (except unit) take it, so only one runs at a time on the QA database.

## 6. First runs, in this order
`shivam-unit`, `shivam-api`, `shivam-db`, `shivam-ui`, `shivam-perf`, `shivam-regression`. After each, check the job page: console log (ends with the run summary), "Test Result" trend (JUnit), "Allure Report" and "Playwright Report" (section 6a).

## 6a. Reports on the build page (SCP-135)
- Every job ends its console with a **run summary**: totals (passed, failed, flaky, skipped, expected failures, did not run, duration), one row per test folder, each failed or flaky test with its file and first error line, and the 5 slowest tests. It is printed by `scripts/ci/run-summary.mjs` from `test-results/results.json` (a Playwright JSON report written only under Jenkins). `shivam-perf` prints two: one after the budget run, one after the production-build run.
- **Allure Report** and **Playwright Report** links on each build page (HTML Publisher, kept per build). The Allure report is built with the `allure` package already in `package.json` (no Java, no Allure plugin). `allure-results` is deleted in the Install stage so a report covers one build only.
- Jenkins blocks scripts in published HTML by default, so the reports would be blank. `jenkins/init.groovy.d/report-csp.groovy` relaxes that policy for this 127.0.0.1-only Jenkins (owner's choice, 2026-12-03): copy it to `~/.jenkins/init.groovy.d/`, it runs at every Jenkins start. To apply it without a restart, run its `System.setProperty(...)` line once in Manage Jenkins > Script Console. To undo: delete the file and restart Jenkins.

## 6b. The nightly run and report (SCP-141, made nightly by SCP-143)
- **Job:** `shivam-nightly`, created like the others (section 4) with Script Path `jenkins/Jenkinsfile.nightly`; no parameters, no credential (the jobs it starts bind their own). The timer is active after its first build: run **Build Now** once after creating it.
- **What it does:** every night at about 00:30-01:00 it runs `shivam-unit`, `shivam-api`, `shivam-db`, `shivam-ui`, `shivam-regression` and `shivam-perf` with `PORTAL_MODE=database` (as production does), then `shivam-files` in files mode, in that order, waits for each and carries on after a failure (a job that does not exist in Jenkins shows as NOT_RUN in the report and the chain goes on, SCP-178), then runs `scripts/ci/nightly-report.mjs`. Measured times: unit 1 min, api 20, db 1, ui 70, regression 83, perf 4, so about 3 hours: the report is ready by about 04:00. The jobs share the `qa-database` lock, so nothing overlaps. The chain stops after 12 hours.
- **In the morning:** open `http://127.0.0.1:8080/job/shivam-nightly/lastBuild/` and click **Nightly Report** (or read the table at the end of its console). One row per job with the Jenkins result, tests (total, passed, failed, flaky, skipped), duration and a link to that job's build (where its Allure and Playwright reports are), a totals row and the verdict (`ALL PASSED` or `NEEDS ATTENTION`), each failed test, and the change since the previous night (failures up or down, new failures, fixed). `nightly-report.html` and `nightly-report.json` are archived; the next night reads the JSON to compare.
- **Counts come from** each job's last `test-results/results.json` in `~/.jenkins/workspace/shivam-<job>/`. A report older than the night's run is ignored (the row then shows the Jenkins result only). `shivam-perf` leaves the production-build run's report.
- **The regression job has no timer of its own any more** (its `H 2 * * *` moved into the chain). Jenkins drops the old timer from the job when regression next runs from the new Jenkinsfile, which is the first nightly chain.
- **Keep the Mac awake.** Jenkins cannot wake a sleeping Mac, and a sleeping Mac at 00:30 skips the night (nothing is an error, the report just is not there). Before leaving it: plugged in, and System Settings > Battery (or Energy) > Options > "Prevent automatic sleeping on power adapter when the display is off" on. The display may sleep and the screen may lock. During the chain the job also runs `caffeinate` for up to 5 hours, so the Mac does not fall asleep between two jobs.
- **Missed night:** start `shivam-nightly` by hand.

## 6c. The live-address watch (SCP-175)
- **Job:** `shivam-watch`, created like the others (section 4) with Script Path `jenkins/Jenkinsfile.watch`. One parameter, `WATCH_PHASE`: `dual` (now: academy is official and the old address still serves) or `moved` (after the root domain has gone to the portfolio: every old path must redirect to academy). The nightly chain starts it without a parameter, so the **first choice is what runs at night**. After Phase D (the root domain has moved) put `'moved'` first in `choices` in `jenkins/Jenkinsfile.watch` (a one-line change, part of the Phase D step in the cutover checklist), then run the job once by hand so Jenkins reads the new default.
- **No credential, no lock, no `.env`:** it sends only GET and HEAD plus one empty POST to each webhook (which must answer 400), to `academy.shivamnamdev.com`, `shivamnamdev.com` and `www.shivamnamdev.com` only. A target on any other host is refused before a request is made.
- **In the morning:** it is the first row of the Nightly Report. A red row lists which check failed and why (for example "expected a redirect to academy.shivamnamdev.com, saw 307 -> www.shivamnamdev.com/courses").
- **By hand:** `node scripts/ci/run-suite.mjs watch` (or `WATCH_PHASE=moved node ...`). About 17 requests in `dual`, about 40 in `moved`, in under 10 seconds.
- **What it does not check:** sign-in, payments, e-mail, the Clerk webhook being Enabled (needs a Clerk secret: keep the daily manual check), anything behind a login.

## 6d. The four production nights (SCP-180, `docs/architecture/prod-runs-four-nights.md`)
For the move to `academy.shivamnamdev.com` only. The strict rule is in code: the counter file `~/.jenkins/prod-runs.json` (never in the repo) says how many nightly runs may use production.
- **Credentials** (Manage Jenkins > Credentials, kind Secret text; the agent never sees them): `prod-clerk-publishable-key`, `prod-clerk-secret-key`, `prod-clerk-webhook-secret`, `prod-admin-api-key`, `prod-supabase-url`, `prod-supabase-anon-key`, `prod-supabase-service-role-key`, `prod-razorpay-key-id`, `prod-razorpay-key-secret`, `prod-razorpay-webhook-secret`, `prod-free-coupon-users`. They are the production values of the `qa-` ones in section 3.
- **Lock:** add a Lockable Resource `prod-database` (section 5).
- **Jobs:** four Pipeline jobs from `jenkins/Jenkinsfile.prod`, named `shivam-prod-api`, `shivam-prod-db`, `shivam-prod-ui`, `shivam-prod-regression`. In each, the first choice of the `SUITE` parameter is that job's own suite (api, db, ui, regression); a job built by hand needs an open window (below).
- **Arm:** `node scripts/ci/prod-counter.mjs arm 4` (run in the repo folder on the Mac; 1 to 7 nights). Each nightly then takes one run before it starts (`take`, printing `TARGET: production, academy.shivamnamdev.com, run 2 of 4`) and runs `watch`, `unit`, the four `prod-` jobs and `files`; `perf` is not run. A manual **Build Now** of `shivam-nightly` counts as a run. With none left the nightly is a QA night again by itself.
- **Check or stop:** `node scripts/ci/prod-counter.mjs status` shows what is left; `disarm` stops at once. A production job refuses (exit 1, nothing runs) unless a nightly took a run in the last 8 hours.
- **Production side (owner):** `NEXT_PUBLIC_QA_FIXTURES=1` and the four `PORTAL_*` flags set to `database` in Vercel Production for the four nights, removed after the fourth run (the QA fixture course is visible to visitors while they are on).
- **After each night:** list leftovers with the `QA-` prefix and remove them with the owner's say-so.

## 7. Rules
- Do not do manual QA on the QA database (or run the dev server flows that write to it) while a job runs.
- Jenkins never runs `tests/prod` (it needs a saved sign-in session). The one job that touches the live site is `shivam-watch`: read-only, no session, host allow-list. The owner's dev server on port 3000 is not used; tests use 3100 (3101 for the production-build perf cases).
- A Mac that sleeps skips the nightly run; start `shivam-nightly` by hand next day.
- Stop Jenkins: `brew services stop jenkins-lts`. Remove it: uninstall the formula and delete `~/.jenkins`.
