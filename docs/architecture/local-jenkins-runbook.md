# Local Jenkins: runbook (SCP-127)

Design and decisions: [local-jenkins.md](local-jenkins.md). Status: slices 1 and 2 are in the repo; **Jenkins itself is not installed yet** (slice 3, done together with the owner).

## 1. What runs
| Job (name it like this) | Script path | Runs | Trigger |
|---|---|---|---|
| shivam-unit | `jenkins/Jenkinsfile.unit` | `tests/unit` | manual |
| shivam-api | `jenkins/Jenkinsfile.api` | `tests/api` | manual |
| shivam-db | `jenkins/Jenkinsfile.db` | `tests/db` | manual |
| shivam-ui | `jenkins/Jenkinsfile.ui` | `tests/ui` (Chromium) | manual |
| shivam-regression | `jenkins/Jenkinsfile.regression` | every `@regression` spec in unit, api, db, ui | manual and nightly (`H 2 * * *`) |
| shivam-perf | `jenkins/Jenkinsfile.perf` | budget specs on the dev server, then the production-build cases (`next build`, `next start` on 3101) | manual |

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

## 4. Create the six jobs
New Item > **Pipeline** > name from the table > Pipeline > Definition **Pipeline script from SCM** > SCM **Git** > Repository URL `https://github.com/shivamnamdev/shivam-portfolio.git` (the repo is public; do not use a `file://` path, Jenkins refuses local checkouts unless a security property is switched on) > Branch `*/main` (or the branch under test) > Script Path from the table. A job only sees code that is **pushed to GitHub** on that branch.

## 5. Lock plugin resource
Manage Jenkins > Lockable Resources > add a resource named `qa-database`. All jobs (except unit) take it, so only one runs at a time on the QA database.

## 6. First runs, in this order
`shivam-unit`, `shivam-api`, `shivam-db`, `shivam-ui`, `shivam-perf`, `shivam-regression`. After each, check the job page: console log (ends with the run summary), "Test Result" trend (JUnit), "Allure Report" and "Playwright Report" (section 6a).

## 6a. Reports on the build page (SCP-135)
- Every job ends its console with a **run summary**: totals (passed, failed, flaky, skipped, expected failures, did not run, duration), one row per test folder, each failed or flaky test with its file and first error line, and the 5 slowest tests. It is printed by `scripts/ci/run-summary.mjs` from `test-results/results.json` (a Playwright JSON report written only under Jenkins). `shivam-perf` prints two: one after the budget run, one after the production-build run.
- **Allure Report** and **Playwright Report** links on each build page (HTML Publisher, kept per build). The Allure report is built with the `allure` package already in `package.json` (no Java, no Allure plugin). `allure-results` is deleted in the Install stage so a report covers one build only.
- Jenkins blocks scripts in published HTML by default, so the reports would be blank. `jenkins/init.groovy.d/report-csp.groovy` relaxes that policy for this 127.0.0.1-only Jenkins (owner's choice, 2026-12-03): copy it to `~/.jenkins/init.groovy.d/`, it runs at every Jenkins start. To apply it without a restart, run its `System.setProperty(...)` line once in Manage Jenkins > Script Console. To undo: delete the file and restart Jenkins.

## 7. Rules
- Do not do manual QA on the QA database (or run the dev server flows that write to it) while a job runs.
- Jenkins never runs `tests/prod`. The owner's dev server on port 3000 is not used; tests use 3100 (3101 for the production-build perf cases).
- A Mac that sleeps skips the nightly run; start the job by hand next day.
- Stop Jenkins: `brew services stop jenkins-lts`. Remove it: uninstall the formula and delete `~/.jenkins`.
