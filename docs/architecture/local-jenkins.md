# Local Jenkins for the test pipelines (Blueprint, APPROVED 2026-11-30)

Status (SCP-127): approved by the owner on 2026-11-30 with the four decisions in section 12. Slice 1 (runner and guard) is built; nothing is installed yet. Installing Jenkins and its plugins (slice 3) is done together with the owner (CONSTITUTION section 7 "inform before installing").

## 1. North Star
One local Jenkins on the owner's Mac that runs the repo's test suites as five named pipelines (regression, UI, API, DB, performance) plus a fast unit one, on demand and nightly, with a visible result page per run. GitHub Actions stays the PR gate; Jenkins is the owner's own, repeatable, unattended test bench.

## 2. Discovery answers (section 3)
1. North star: above.
2. Integrations: the **QA** Supabase project, Clerk (test instance), Razorpay test keys, as in `.github/workflows/playwright.yml`; `SUPABASE_SERVICE_ROLE_KEY` is also needed locally by the db specs. Keys are entered by the owner in Jenkins credentials; the agent never sees or writes them.
3. Source of truth: the specs under `tests/` and the suite rules in `tests/README.md`; this plan for the Jenkins layout.
4. Delivery payload: the Jenkins job page (console with a run summary table, JUnit trend, Allure and Playwright HTML reports per build; SCP-135, runbook section 6a).
5. Behavioural rules (owner-visible): never run against production (`tests/prod` is excluded and a guard refuses a non-QA database); one pipeline at a time (specs share accounts and a fixed port); the owner's dev server on port 3000 is never touched (tests use 3100).

## 3. Pipelines
One shared runner, `scripts/ci/run-suite.mjs <suite>`, holds the command per suite so Jenkins and a human run exactly the same thing. Each Jenkins job is a small `jenkins/Jenkinsfile.<suite>` that checks out the repo, runs `npm ci`, calls the runner and publishes the results.

| Pipeline | What it runs | Notes |
|---|---|---|
| unit | `tests/unit` | seconds, no database |
| api | `tests/api` (admin API specs one worker) | writes to QA |
| db | `tests/db` | needs the service key, writes to QA |
| ui | `tests/ui`, Chromium | dev server on 3100 |
| regression | every spec tagged `@regression` (about 103 files), Chromium | longest, nightly |
| performance | `tests/perf` budgets (dev server and a production build) | k6 sustained load is a separate, optional step (needs k6 installed) |
| watch (SCP-175) | `tests/watch`, request-only checks of the live addresses | no database, no credential, no lock; see [prod-watch.md](prod-watch.md); job `shivam-watch` |

Common settings: `PORT=3100 E2E_SEED_PERSONAS=1 NEXT_PUBLIC_QA_FIXTURES=1`, `--workers=1`, retries 0 (a flaky spec should be seen, not hidden).

## 4. Safety rules
- **QA only.** The runner refuses to start when `NEXT_PUBLIC_SUPABASE_URL` is not the value of the `EXPECTED_QA_SUPABASE_URL` job parameter (exit 1, prints no key). `tests/prod` is never run by Jenkins (it needs a saved sign-in session). One exception, SCP-175: `shivam-watch` runs `tests/watch`, which is read-only, uses no session or key and only talks to the three hosts of the site (allow-list in `scripts/ci/watch.mjs`); it does not use the QA database, the guard or the lock.
- **One at a time.** `disableConcurrentBuilds` per job plus one shared Lockable Resource `qa-database` across all jobs, because specs share accounts and clean up by prefix.
- **Secrets only in the Jenkins credential store**, injected as environment variables for the run, never echoed (masked), never committed. `.env*` files are not read by the pipelines.
- Jenkins listens on `127.0.0.1:8080` only.

## 5. Triggers and reports
- Manual "Build with parameters" for every job; every night the `shivam-nightly` chain runs all six jobs one by one (`H(30-59) 0 * * *`, SCP-143; the Mac must be awake, see risks). Until SCP-143 the regression job had its own nightly timer (`H 2 * * *`). No webhook from GitHub (a local server is not reachable from it); polling is off by default.
- JUnit XML (`test-results/junit.xml`, added to `playwright.config.ts` through a reporter entry that is active only when `JENKINS_URL` is set), Playwright HTML report archived, Allure result folder archived (the existing `report:allure` script).

## 6. What would be installed (needs the owner's yes, nothing done yet)
| Item | Why | Changes |
|---|---|---|
| Jenkins LTS, via Homebrew `brew install jenkins-lts` (Docker image is the alternative) | the server | Homebrew files, a user service; it brings its own supported Java (the Java 27 on this Mac is newer than Jenkins supports) |
| Jenkins plugins: Pipeline, Git, Credentials Binding, JUnit, HTML Publisher, Lockable Resources, Timestamper, AnsiColor (Allure report built with the npm package, no plugin) | pipelines, results, locking | the Jenkins home folder only; the list is kept in `jenkins/plugins.txt` |
| k6 (`brew install k6`), **optional, later** | sustained-load performance | Homebrew only |

No change to `package.json` or the lock file. Playwright browsers are already installed on this machine.

## 7. Files this would add or change (after approval)
`jenkins/Jenkinsfile.{unit,api,db,ui,regression,perf}`, `jenkins/plugins.txt`, `scripts/ci/run-suite.mjs` with unit tests `tests/unit/ci-run-suite.spec.ts` (suite to command mapping, the QA guard, refusals), a JUnit reporter entry in `playwright.config.ts`, `docs/architecture/local-jenkins-runbook.md` (install, credentials, creating the six jobs), `tests/README.md` and `docs/testing/CHANGELOG.md` lines, the CONSTITUTION maintenance log.

## 8. Slices (each shown to the owner before commit)
1. Runner and guard with unit tests, no Jenkins needed.
2. The six Jenkinsfiles, plugin list, JUnit reporter, runbook.
3. Install Jenkins and the plugins together with the owner, enter credentials, create the jobs, first green run of `unit`, then `api`, `db`, `ui`, `performance`, and last `regression`.
4. Optional: k6 sustained load, nightly schedule. (Allure: done without a plugin in SCP-135.)

## 9. Risks
| Risk | Mitigation |
|---|---|
| Pipelines write to the same QA database the owner uses on localhost | runs are serialised by the lock; test data uses the `qa-` prefixes and the existing cleanups; the owner should not do manual QA work during a run |
| The Mac sleeps during the nightly run | `scripts/ci/run-suite.mjs` wraps the run in `caffeinate -dims` on macOS (SCP-130: a display sleep mid-run gave `net::ERR_NETWORK_IO_SUSPENDED`); a Mac that is asleep before the run starts still misses a night, which is not an error |
| A full regression takes a long time and uses the machine | nightly slot, one worker, the owner can abort the build |
| Node on this Mac (26) differs from CI (24) | the runner prints both versions; a mismatch is reported, not hidden |
| Secrets typed into Jenkins by hand | the runbook lists the exact variable names; masked in logs |

## 10. Rollback
Stop and uninstall the Homebrew service; delete `jenkins/` and `scripts/ci/`; the repo's tests and GitHub Actions are untouched.

## 11. Decisions the owner must make (recommendation first)
1. How Jenkins runs: Homebrew on the Mac (recommended, uses the installed Node and browsers) or Docker (cleaner, but needs Docker started and a custom image with Node and Playwright).
2. Which database: the QA project you already use on localhost, serialised by the lock (recommended) or a second, separate QA project for Jenkins.
3. Triggers: manual plus a nightly regression (recommended), manual only, or also polling GitHub.
4. Performance: the existing budget specs now and k6 later (recommended), or install k6 in the first round.

## 12. Owner decisions (2026-11-30)
1. Jenkins runs on the Mac through Homebrew (`jenkins-lts`). Docker was offered as acceptable if ever needed; it is not needed for this plan and stays a fallback.
2. The pipelines use the existing Supabase QA project that localhost uses (serialised by the lock, guard checks the URL).
3. Triggers: manual with parameters plus a nightly regression.
4. Performance: the existing budget specs now (`tests/perf/perf-budgets.spec.ts`); k6 sustained load later, with its own install approval. The production-build perf cases (`PERF_PRODUCTION=1`) need `next build` and `next start` and are added with the Jenkinsfiles in slice 2.

## 13. Slice 1 built (2026-11-30)
`scripts/ci/suites.mjs` (pure suite table, QA guard, command builder), `scripts/ci/run-suite.mjs <suite> [--dry-run]` (exit 1 = guard refused, 2 = bad usage, otherwise the Playwright exit code), unit tests CI-UNIT-001..007 (`tests/unit/ci-run-suite.spec.ts`). The guard compares `NEXT_PUBLIC_SUPABASE_URL` with `EXPECTED_QA_SUPABASE_URL` and refuses `PROD_URL`; its messages never contain a URL or key.

## 14. Slice 2 built (2026-11-30, not yet committed)
`jenkins/Jenkinsfile.{unit,api,db,ui,regression,perf}`, `jenkins/plugins.txt`, `docs/architecture/local-jenkins-runbook.md`, a `perf-prod` suite (production build on port 3101, guard checked before the build), the JUnit reporter in `playwright.config.ts` (active only when `JENKINS_URL` is set; checked: the file appears with it and not without it). The expected QA URL is a Jenkins credential (`qa-expected-supabase-url`), not a job parameter, so the nightly run needs no typing. Tests CI-UNIT-010..014 check that the Jenkinsfiles, the plugin list and the runbook agree with the runner. The Groovy itself is only parsed when Jenkins loads it (slice 3).

## 15. First run findings (2026-11-30)
Jenkins LTS 2.580.2 installed with Homebrew and started on 127.0.0.1:8080; AnsiColor was missing and was installed through the Jenkins API; the six jobs were created through the API. Two defects found by the first `shivam-unit` runs and fixed: (1) a `file://` repository is refused by the Git plugin, so the jobs read the public GitHub repo; (2) the unit suite started the dev server (Playwright `webServer`), which cannot start without Clerk keys, so the unit suite now sets `PW_NO_WEBSERVER=1` and the config honours it (CI-UNIT-008).

## 9. Weekly run and report (SCP-141, owner request 2026-12-06)

**North Star:** once a week, every verification runs and the owner gets one report that says what passed, what failed and what changed since last week.

- **Integrations:** Jenkins only; no new plugin (`build` step is in `workflow-aggregator`, HTML is shown by `htmlpublisher`), no credential, no e-mail, no SQL.
- **Source of truth:** each job's last Playwright JSON report (`test-results/results.json` in its workspace) and the Jenkins result and duration of the build the weekly job started. The previous weekly report (`weekly-report.json`, archived) is the comparison.
- **Delivery payload:** the Weekly Report page and console table of the build; `weekly-report.json` shape is `{ startedAt, verdict, unhealthy[], rows[{ name, result, durationMs, url, passed, failed, flaky, skipped, expectedFailures, total, failures[], hasResults }], totals, changes[{ name, hasPrevious, newFailures[], fixed[], failedDelta }], hasPrevious }` (`scripts/ci/weekly.mjs`, unit tests CI-WEEK-001..008).
- **Behavioural rules:** files mode; never stops at the first failure; the build result of `shivam-weekly` is not changed by the report (the report says `NEEDS ATTENTION`); a job without a fresh report is shown with its Jenkins result only; a job that never ran is unhealthy.
- **Schedule:** `H 1 * * 0` (Sunday). Open choice for later: e-mail the report (needs an SMTP credential in Jenkins).

**Changed 2026-12-07 (SCP-143, owner request):** the chain runs every night instead of every Sunday. Job `shivam-nightly` (`jenkins/Jenkinsfile.nightly`, `H(30-59) 0 * * *`), report `scripts/ci/nightly.mjs` and `nightly-report.mjs` (tests CI-NIGHT-001..008), compared with the previous night. The regression job's own nightly timer is removed so it does not run twice. The Sunday `shivam-weekly` job was never created in Jenkins and is gone. The owner keeps the Mac on; the chain keeps it awake between jobs with `caffeinate` (runbook 6b).

**Changed 2026-12-10 (SCP-148, owner request):** the nightly jobs run with `PORTAL_MODE=database`, as production does. A seventh job `shivam-files` (suite `files`, `--grep @files-mode`) runs in files mode the cases that are skipped or expected to fail in database mode (ENG-FILES-001/002, ENRA-FRE-004/007, PAYA-AMT-004), so nothing that ran before is lost. CAT-UI-004 needs `PORTAL_CATALOG=database` with coupons on files, a mix no job sets: it was skipped before this change too. CI-UNIT-031 keeps the tag in step. The job `shivam-files` must exist in Jenkins before the chain uses it.
