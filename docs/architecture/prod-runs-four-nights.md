# QA jobs on the live address for four nights (Blueprint, APPROVED 2026-12-27, SCP-180; code awaits the prod- credentials and Vercel flags)

Owner request (2026-12-27): "full run on prod, only for the next 4 days, to ensure everything is good on the new domain, and this is a strict rule". Owner answers: the QA fixtures flag may be on in production; `perf` is excluded; the window is the **next four nightly runs**. This document amends the rule in `local-jenkins.md` sections 1 and 4 ("never run against production") for those four runs only.

## 1. North Star

After the move to `academy.shivamnamdev.com`, four nightly reports show the same suites that pass on QA also pass against the live address, so any difference between the two (a missing env var, a Clerk or Razorpay setting, a redirect, a cookie domain) is found in four nights and fixed.

## 2. Scope

| Job | Four production nights |
|---|---|
| unit, files | unchanged (no server; `files` needs a local server by design) |
| api, db, ui, regression | run against `https://academy.shivamnamdev.com`, no local server |
| perf | **excluded** (owner decision: no load on the live site) |
| watch | unchanged, still first |

## 3. Strict rule (enforced in code, not by memory)

- A counter file `~/.jenkins/prod-runs-left` holds `4`. Each production run decrements it **before** it starts. At `0` the production mode **refuses to run** (exit 1) and the nightly goes back to the QA jobs by itself.
- Built as (2026-12-30): there is no parameter on `shivam-nightly`. The owner arms the counter once (`node scripts/ci/prod-counter.mjs arm 4`); each nightly takes one run, and the production jobs (`shivam-prod-api`, `-db`, `-ui`, `-regression`, from `jenkins/Jenkinsfile.prod`) refuse to run unless a nightly took a run in the last 8 hours. A cron-started build cannot be given a parameter for four unattended nights, and an armed counter is the only switch.
- The QA guard (`checkQaGuard`) is not weakened for the QA jobs. A new, separate check `checkProdGuard` allows only `academy.shivamnamdev.com` and only while the counter is above 0.
- Every report and every console states the target on its first line (`TARGET: production, academy.shivamnamdev.com, run 2 of 4`).

## 4. What must exist in production (owner side)

- `NEXT_PUBLIC_QA_FIXTURES=1` and the four `PORTAL_*` flags set to the values the tests assume, as Vercel production env vars, for the four nights; the flag is **removed again after the fourth run** (the fake QA course and its test coupons are visible to visitors while it is on).
- The test accounts in `tests/support/personas.ts` must exist in the production Clerk instance. **Risk:** `E2E_SEED_PERSONAS=1` rewrites the enrolment rows of those accounts and restores them at the end; on production those are real rows. Use accounts that belong to the owner, or tell me which persona is a real learner so it can be left out.
- Razorpay: tests mock the gateway in the browser; the api specs create real orders with the production key (no charge is taken), so the production Razorpay key id and secret are needed.

## 5. Jenkins credentials needed (new ids, prefix `prod-`; never pasted in chat)

| Credential id | Variable | Used for |
|---|---|---|
| `prod-clerk-publishable-key` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | pages sign-in |
| `prod-clerk-secret-key` | `CLERK_SECRET_KEY` | minting sign-in tokens for the test accounts |
| `prod-supabase-url` | `NEXT_PUBLIC_SUPABASE_URL` | seeding and checks |
| `prod-supabase-anon-key` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | read checks |
| `prod-supabase-service-role-key` | `SUPABASE_SERVICE_ROLE_KEY` | seeding and cleanup (the highest risk; see section 6) |
| `prod-admin-api-key` | `ADMIN_API_KEY` | admin API specs |
| `prod-razorpay-key-id`, `prod-razorpay-key-secret` | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | order creation specs |
| `prod-clerk-webhook-secret`, `prod-razorpay-webhook-secret` | webhook signature specs | only if their specs must run |
| `prod-free-coupon-users` | `NEXT_PUBLIC_QA_FREE_COUPON_USERS` | free-enrolment specs |

## 6. Risks accepted by the owner's decision

- Test rows (coupons, enrolments, labs content, `exam_attempts`, notifications) are written to the live database. Each spec cleans up after itself; a failed cleanup leaves rows. After each night I list leftovers by their `QA-` prefix and remove them with the owner's say-so.
- The service-role key bypasses row-level security: a spec bug can touch real rows. Mitigation: the first run is `api` only, read through, before the rest.
- A failing run can leave a persona's enrolments changed until the teardown runs; the next run restores them.

## 7. Delivery

- `scripts/ci/suites.mjs` gains the production target (no local server, `baseURL` from the target), `checkProdGuard`, and the counter logic as pure functions with unit tests (allowed host, counter at 4, 1, 0, refusal after 0, QA guard unchanged).
- `playwright.config.ts` takes a `RUN_TARGET_URL` that sets `baseURL` and skips the web server while keeping the `tests/api`, `tests/db` and `tests/ui` projects.
- `Jenkinsfile.nightly` passes `RUN_TARGET` to the four jobs; each job binds the `prod-` credentials instead of the `qa-` ones when it is `production`.
- After the fourth run the counter reaches 0; I write the findings into `docs/blast/findings.md` and Jira.

## 8. Owner approvals (1 given 2026-12-27; 2 and 3 still open)

1. This Blueprint.
2. The production credentials in section 5 created in Jenkins (not pasted here), and the Vercel flags in section 4.
3. Which persona accounts are safe to seed on production.
