# Nightly watch of the live addresses (Blueprint, APPROVED 2026-12-26; slices W1 to W3 built, W4 after Phase D)

A new, read-only Jenkins job that checks every night, and after every deploy on demand, that `academy.shivamnamdev.com` and the old addresses behave as the move to the academy address expects. Part of SCP-175 (Phase D, item 6) and the watch period of SCP-149. Owner decisions (2026-12-26): build it; run it in the local Jenkins only; no MX check (the domain has no MX records, checked with `dig` on 2026-12-26); report only, no e-mail alert. Built the same day, see section 13.

## 1. North Star

Every morning the owner opens one report and knows whether the live addresses are healthy. A broken redirect, a login wall, a certificate about to expire, a webhook that no longer refuses unsigned requests or a changed `og:url` shows up as a red line with the address and the reason, so it can be tested and fixed the same day.

## 2. What it covers, and what it does not

It covers only what can be checked **without signing in and without changing anything**: public pages, redirects, headers, the certificate, the refusal of unsigned webhook calls and DNS. It does not replace the other tests.

| Covered (this job) | Not covered, and what covers it instead |
|---|---|
| Public pages answer (200) with the right address in `og:url` and `/privacy` | Sign-in, sign-out, Google sign-in: manual on launch day; `tests/prod` needs a session only the owner can create |
| Protected pages (`/dashboard`, `/learning`, `/admin`, `/api-docs`) send an anonymous visitor to sign-in and back to the same address | Lessons, labs, certificate, admin portal behind a login: the nightly QA jobs test the code; `tests/prod` after a deploy |
| Webhook routes refuse an unsigned request (400), so they are reachable and verifying | Whether Clerk still has the endpoint **Enabled** and delivers (needs a Clerk secret): the daily manual check in the cutover checklist |
| Old addresses: before Phase D they redirect or serve as planned; after Phase D every old path ends on the matching academy page, same path and query | E-mail delivery, payments, refunds: manual, once, on launch day |
| Certificate of each host valid for more than 14 days | Content of the database, performance under load: nightly QA jobs, `perf` jobs |

So: **not every case**. It answers "is the front door right?", not "does the whole product work?".

## 3. Integrations and safety rules

- **Integrations:** none that need a key. No Clerk, Supabase, Razorpay or Gmail credential, no saved session, no `.env` file. Nothing is stored in Jenkins credentials for this job.
- **Read-only:** only `GET` and `HEAD`, plus one `POST` with an empty body to each webhook route, which must be refused. Anything else is impossible by construction: the request helper accepts no other method, and a unit test says so.
- **Allow-list of hosts:** `academy.shivamnamdev.com`, `shivamnamdev.com`, `www.shivamnamdev.com`. A target on any other host is refused before a request is made. Redirects are never followed automatically; each hop is checked against the same list.
- **Gentle:** about 40 requests a night, one at a time, a fixed User-Agent (`shivam-watch/1`), 15 second timeout, no retry storms (one retry after 5 seconds for a network error only).
- **Separate from the QA jobs:** it does not use the QA guard, the QA database or the `qa-database` lock, and it never starts a server. The rule in `local-jenkins.md` section 4 ("`tests/prod` is never run by Jenkins") stays true: this job does not run `tests/prod`; the section is amended to name this one exception.

## 4. Data shapes (defined before coding)

```ts
type Phase = "dual" | "moved";            // dual: academy is official, old address still serves (now). moved: after Phase D.
type Expect =
  | { kind: "status"; status: number; bodyIncludes?: string[]; ogUrl?: string }
  | { kind: "redirect"; status: 301 | 302 | 307 | 308; locationHost: string; locationPath?: string; keepQuery?: boolean }
  | { kind: "refused"; status: 400 }       // unsigned webhook call
  | { kind: "tls"; minDays: number }
  | { kind: "signin-redirect"; backTo: string }
  | { kind: "anyOf"; of: Expect[] };
type Target = { id: string; method: "GET" | "HEAD" | "POST"; url: string; expect: Expect };
type Row = { id: string; ok: boolean; observed: string; reason?: string };   // observed never holds a body or a cookie
```

`targetsFor(phase)` builds the list (pure). `judge(target, response) -> Row` decides (pure). The Playwright spec only fetches and calls `judge`, so the rules are unit-tested without a network.

## 5. The checks

Phase `dual` (now): `academy` `/` 200 and `og:url` = academy; `/courses`, `/labs`, `/privacy` 200 and `/privacy` says "purchase from academy.shivamnamdev.com"; `/dashboard`, `/learning`, `/admin`, `/api-docs` redirect to the Clerk sign-in host with `redirect_url` back to academy; both webhook routes answer 400 to an unsigned POST; `/api/labs/tracks` 200 with a `data` array; no 401 or 403 anywhere (a Vercel login wall would show up as one). `shivamnamdev.com` redirects to `www`; `www` answers 200 with the academy `og:url` (same project). Certificates of the three hosts.

Phase `moved` (after Phase D, one parameter change): `shivamnamdev.com` and `www` answer 200 with the portfolio and a link to the academy; the list of old paths (`/courses`, `/learning`, `/labs`, `/admin`, `/privacy`, `/share/<id>`, …) each redirect to the same path and query on academy; academy list unchanged;

## 6. Delivery

- A Jenkins job `shivam-watch`, from `jenkins/Jenkinsfile.watch`, like the other six: one parameter `WATCH_PHASE` (`dual` or `moved`), JUnit and Playwright reports, the run summary table.
- Added to the nightly chain (`NIGHTLY_JOBS`, `Jenkinsfile.nightly`) so its result is a row in the nightly report, listed **first** (it takes seconds and says most about the live site).
- A failing job turns the nightly report red. No e-mail is sent (that would need a credential); the owner reads the report each morning.
- The owner creates the Jenkins job once from the Jenkinsfile, as for the other jobs (runbook section to be added).

## 7. Files this would add or change (after approval)

New: `scripts/ci/watch.mjs` (pure rules), `tests/watch/watch.spec.ts` (request-only Playwright), `playwright.watch.config.ts` (no browser, no web server, no global setup, JUnit and JSON reporters), `jenkins/Jenkinsfile.watch`, `tests/unit/ci-watch.spec.ts`.
Changed: `scripts/ci/suites.mjs` (suite `watch`, no database, own config), `scripts/ci/nightly.mjs` and `jenkins/Jenkinsfile.nightly` (one more job), `docs/architecture/local-jenkins.md` (section 4 exception, section 3 table), `docs/architecture/local-jenkins-runbook.md`, `docs/blast/task_plan.md`, `CONSTITUTION.md` maintenance log. No SQL, no new package, no new environment variable.

## 8. Unit tests (ship with the code)

`WATCH-UNIT-001..`: allow-list refuses another host and a redirect to another host; only `GET`, `HEAD` and the empty webhook `POST` can be built; `judge` passes and fails each `Expect` kind (status, `og:url`, redirect host, path and query kept, 400 refusal, certificate days); `targetsFor("dual")` and `targetsFor("moved")` hold exactly the lists in section 5; `observed` never contains a body, cookie or token; the nightly job list and the Jenkinsfile contain `watch` (like the existing `ci-jenkinsfiles` and `ci-nightly` specs).

## 9. Slices (each shown to the owner before commit)

| Slice | Content | Target |
|---|---|---|
| W1 | `scripts/ci/watch.mjs` and its unit tests, doc amendments | 2026-12-28 |
| W2 | `tests/watch`, config, `watch` suite; run by hand against academy; findings fixed | 2026-12-28 |
| W3 | `Jenkinsfile.watch`, nightly chain and report, runbook; owner creates the job | 2026-12-29 |
| W4 | Switch `WATCH_PHASE` to `moved` right after Phase D; add the redirect list of the portfolio | launch day |

Ready before the 31 December or 1 January launch, so at least two nights of results exist before the move.

## 10. Risks

| Risk | Mitigation |
|---|---|
| The Mac sleeps, so a night is missed (the existing nightly has the same limit) | The report says "not run" rather than green; `caffeinate` already wraps runs. A second option is in section 11 |
| A check is wrong and cries wolf every night | Slice W2 runs it by hand against the live site first; any rule that cannot be stated exactly is left out |
| The job itself harms the site | Read-only, about 40 requests, allow-list, unit-tested |
| `Phase` left on `dual` after the move | `moved` is part of slice W4 and of the Phase D checklist item |

## 11. Decisions for the owner (recommendation first)

1. **Build it as described** (recommended), or only report by hand with `curl`. *Decided: build.*
2. **Where it runs:** Jenkins on the Mac in the nightly chain (recommended, as you asked). *Decided: local Jenkins only.* Option, not taken: also a free scheduled GitHub Actions run every few hours, which does not depend on the Mac being awake; it would be a second, tiny workflow. Say if you want it.
3. **MX check:** dropped. The domain has no MX records (checked with `dig`, 2026-12-26), so there is nothing to guard.
4. **Alerts:** report only (recommended; an e-mail needs a credential), or add one later. *Decided by default: report only.*

## 12. Rollback

Delete the Jenkins job and remove `watch` from the nightly chain. No data, no production setting and no other job is affected.

## 13. Built (2026-12-26, not yet committed)

- **W1** `scripts/ci/watch.mjs` (allow-list, `assertSafe`, `targetsFor`, `judge`, `ogUrlOf`) and `tests/unit/ci-watch.spec.ts` (WATCH-UNIT-001..015). Two bugs found by the tests and fixed before the live run: a missing `og:url` was reported as the academy host, and an unknown check type fell through as an ordinary failure.
- **W2** `tests/watch/watch.spec.ts`, `playwright.watch.config.ts`, suite `watch` in `scripts/ci/suites.mjs`; the main `playwright.config.ts` now ignores `tests/watch`. Live run, phase `dual`: **16 of 16 checks passed** in about 8 seconds. Phase `moved` against today's site fails 28 checks with readable reasons (the old paths do not redirect yet), which shows the watch catches the problem it is for.
- **W3** `jenkins/Jenkinsfile.watch` (no credential, no lock, no `.env`), `watch` added first to the nightly chain (`NIGHTLY_JOBS`, `Jenkinsfile.nightly`; it has no `PORTAL_MODE` parameter), `local-jenkins.md` section 3 and 4, runbook sections 1, 4 and 6c.
- **Changed after the first live run:** the bare domain may redirect to `www` first in the `moved` phase (a domain redirect in Vercel), as long as the path and query are kept; `www` itself must go straight to academy. The end-of-run summary was dropped: Playwright restarts its worker after a failed test, so it printed in fragments, and the JUnit, JSON and Allure reports already list each failed check with its reason.
- **Checks:** unit suite 698 passed, 3 skipped; `tsc` clean. No lint config exists in the repo.
- **Left for the owner:** create the Jenkins job `shivam-watch` (runbook sections 4 and 6c) and run **Build Now** once. **W4:** after Phase D put `'moved'` first in `choices` of `Jenkinsfile.watch`.
