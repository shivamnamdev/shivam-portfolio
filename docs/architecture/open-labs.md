# Open Labs: HackerRank-style practice for every course (Blueprint, APPROVED 2026-12-06)

Date: 2026-12-06. Branch: `feat/open-labs-blueprint` (from `main`). Status: **APPROVED by the owner on 2026-12-06 with the recommendations of section 11 (Q1 amended by the owner, see section 3a). No implementation code exists yet; slice L1 starts on the owner's word.**

Owner request (2026-12-06): a new **Labs** navigation item where Git, Linux and Python labs can be practised; labs written in the portal (questions, tests, solutions) instead of GitHub files; "HackerRank type of labs for all of my courses". The owner will describe, course by course, how each course's labs must look (section 9 is the form for that).

## 1. North Star

The owner writes a lab challenge in the admin portal in one form (statement, starter, tests, hints, solution), proves it with one button, publishes it, and a learner practises it on `/labs` in a HackerRank-style screen: problem on the left, editor or terminal on the right, **Run** against the sample tests, **Submit** against all tests, a per-test pass or fail list, and a saved history. No GitHub file and no raw URL is involved.

## 2. What we take from the enterprise Course Manager guide

No VMs. The environment is the browser (Pyodide, the git simulator, a Linux simulator).

| Course Manager concept | Open Labs equivalent |
|---|---|
| Course blueprint vs Event (a run) | **Challenge** (the definition) vs **Attempt** (one learner run); no cohort, no enrolment needed |
| Manual with steps, draft, publish, versions | Challenge with draft, publish, discard (same behaviour as the curriculum editor) |
| Learning Console preview | **Try as learner** on every challenge |
| Lab actions and scripts (validate, reset) | **Checks** are data (no admin-written scripts); **Reset** restores the starter |
| Tags | Tags and difficulty on every challenge (useful here) |
| Activity and reports | Per-challenge attempts, pass rate, hints used, in Reports |
| Entitlements | None: practice is open; paid-course labs are decision Q3 |

Skipped on purpose (same reasons as the epic plan): templates, VMs, regions, CMHelper, scripts, Virtual Browser, File Drop, delayed provisioning, scheduling, consumption control, LMS and SSO.

## 3. The learner screen (HackerRank pattern)

Desktop: two panes. Left: title, difficulty, tags, points, statement (text and code blocks), constraints, sample cases, hints (revealed one at a time), solution (after the learner has submitted once, same rule as SCP-54 `canViewSolution`). Right: the workspace for the lab kind (below), a bar with **Run**, **Submit**, **Reset**, then a results panel: one row per test (name, pass or fail, expected vs actual for sample tests only; hidden tests show pass or fail and a name, never the data), the score (`passed of total`), and run time.
Phone: panes become tabs (Problem, Code, Results). Keyboard: Ctrl or Cmd+Enter runs, Ctrl or Cmd+Shift+Enter submits.

### 3a. The open question and the sign-in prompt (owner addition, 2026-12-06)

> **Replaced 2026-12-08** by [labs-open-and-solution-points.md](labs-open-and-solution-points.md): every published challenge is open to everyone, and the `open` flag is ignored. The guest's kept submission and its claim after sign-in below still apply.

One challenge of a track can be marked **open** (`open: true`): anyone, signed in or not, can read it, **Run** it and **Submit** it, and sees the real result. Every other challenge of the track shows a lock and needs sign-in to open.

- A signed-out visitor's Submit is graded by the server like any other (the browser is never trusted for a score) but **stored nowhere on the server**. The submitted code and the result are kept only in that browser tab (`sessionStorage`), so a refresh does not lose them.
- The moment the visitor presses **Next question** (or any locked challenge), a dialog opens: "Sign in to save your progress" with the result they just got, a **Sign in** button (Clerk, returning to the same challenge) and a **Create account** button. A secondary "Not now" keeps them on the open challenge (the next one stays locked); it never lets them skip the lock.
- After sign-in the page sends the kept submission once to `POST /api/labs/challenges/{slug}/submit` with `claim: true`; the server **re-grades it** (it does not trust the stored result), saves it as the learner's first attempt, then the page moves on to the next question. If the re-grade fails or the code is empty, nothing is saved and the learner just continues.
- Abuse limits for guests: server grading for a signed-out visitor is rate limited per client address (`rate_limit_take`, tighter than for signed-in learners), code size capped, same sandbox. If the limit is hit the page says so and still allows **Run** in the browser.
- Only one open challenge per track is allowed (a validator rule, `LAB-UNIT` tests it); publishing a second open one in the same track is refused with a clear message, so the admin chooses which one is the taste.
- Admin form: an **"Open to everyone (free sample of this track)"** switch with a one-line hint.

Lab kinds (the workspace differs, the screen does not):

| Kind | Workspace | Run (sample tests) | Submit (all tests) |
|---|---|---|---|
| `python` | Monaco editor, stdin box | In the browser, Pyodide (already in the learning page) | **On the server**, the existing sandboxed Pyodide worker (`lib/runExam.ts`, empty environment, 20 s limit), rate limited |
| `git` | Terminal plus repo graph (`GitGraphVisualizer`, the existing git simulator) | Browser, simulator state compared with the expected state | Server compares the learner's command log against the checks by replaying it in the same pure simulator code |
| `linux` | Terminal on a simulated file tree (new, written by us) | Browser, simulator | Same replay idea: the server replays the command log on the starting tree and checks the final tree |
| later (`sql`, `javascript`, ...) | Added only when a course needs it | | |

Hidden tests stay on the server for **Submit**, so a learner cannot read the answers in the page bundle (lesson of SCP-53 and SCP-45). Sample tests and the solution reveal are the only data sent to the browser.

## 4. Source of truth and data shapes (data first)

Challenges and tracks live in the existing `content_docs` table as new kinds `lab_track` and `lab_challenge`: **no new table.** *Correction found while building L1 (2026-12-07): `content_docs.kind` has a CHECK constraint from SQL step 7, so the two new kinds need one small statement, `docs/testing/sql/step11a-lab-doc-kinds.sql` (with rollback), run by the owner on QA first.* Types (hand-written validators in `lib/labs/`, no new package, per decision D7 of the epic):

```ts
type LabKind = 'python' | 'git' | 'linux';
type Difficulty = 'easy' | 'medium' | 'hard';
type Status = 'draft' | 'published' | 'archived';

type Track = {                         // what the learner sees as a group: "Python Foundation", "Git", "Linux basics"
  slug: string; title: string; kind: LabKind; courseSlug?: string;   // courseSlug ties a track to a course page ("Practice this course")
  description: string; order: number; status: Status; version: number;
};

type Challenge = {
  id: string; slug: string; trackSlug: string; kind: LabKind;
  title: string; difficulty: Difficulty; tags: string[]; points: number; order: number;
  open: boolean;                       // true: anyone may open and submit it without signing in (section 3a); at most ONE open challenge per track
  statementMd: string;                 // rendered as escaped text and code blocks, never raw HTML
  constraintsMd?: string;
  starter: PythonStarter | GitStarter | LinuxStarter;
  checks: Check[];                     // at least one 'sample'; hidden ones are server only
  hints: string[];                     // revealed in order; each reveal is counted
  solution: PythonSolution | CommandSolution;   // server only until the learner has submitted
  timeLimitMs?: number;                // python only, capped by the server limit
  status: Status; version: number; updatedAt: string; updatedBy: string;
};

type PythonStarter = { code: string; stdinSample?: string; files?: Record<string, string> };   // files: SCP-152, docs/architecture/labs-multi-file.md
type GitStarter    = { repo: GitRepoState };            // commits, branches, files, HEAD
type LinuxStarter  = { tree: FsNode; cwd: string; user?: string };

type Check =
  | { id: string; name: string; visibility: 'sample' | 'hidden'; kind: 'stdout';   stdin?: string; expected: string; compare: 'exact' | 'trim' | 'ignore-case' }
  | { id: string; name: string; visibility: 'sample' | 'hidden'; kind: 'call';     setup?: string; call: string; expected: string }        // python: "solve(3, 4)" == "7"
  | { id: string; name: string; visibility: 'sample' | 'hidden'; kind: 'git-state'; rule: GitRule }                                          // branch exists, HEAD on X, file content, commit count, no merge commits...
  | { id: string; name: string; visibility: 'sample' | 'hidden'; kind: 'fs-state';  rule: FsRule }                                           // path exists, mode 600, content contains, file absent...
  | { id: string; name: string; visibility: 'sample' | 'hidden'; kind: 'used-command'; command: string; mustUse: boolean };                 // optional: the learner must (not) use a command

type PythonSolution  = { code: string; explanationMd?: string };
type CommandSolution = { commands: string[]; explanationMd?: string };
```

Learner side (this one **needs SQL**, written as `docs/testing/sql/step11-lab-attempts.sql` with a rollback and run by the owner on QA first; RLS on, no anon or authenticated grants, written only by server routes):

```ts
type LabAttempt = {                    // table lab_attempts, one row per Submit (Run is not stored)
  id: string; userId: string; challengeId: string; challengeVersion: number;
  submitted: string;                   // python code, or the command log for git and linux (capped, e.g. 64 KB)
  passed: number; total: number; score: number; hintsUsed: number; durationMs: number; createdAt: string;
};
// Best score per (userId, challengeId) is derived, not stored. Guest submissions on the open challenge are not stored (section 3a); a claim after sign-in is re-graded and stored as a normal attempt.
```

Admin API (all new routes under `/api/admin/v1/labs`, same conventions as the epic: `{ success, data | error }`, `If-Match` version, audit row per write, owner and admin keys, Swagger entry per operation):
`GET/POST /labs/tracks`, `PATCH/DELETE /labs/tracks/{slug}`, `GET/POST /labs/challenges`, `GET/PATCH/DELETE /labs/challenges/{id}`, `POST /labs/challenges/{id}/publish`, `POST .../discard`, `POST .../verify` (runs the stored solution against every check and returns the per-check result: the button that must be green before Publish), `POST /labs/reorder`.
Learner API: `GET /api/labs/tracks`, `GET /api/labs/challenges/{slug}` (statement, starter, sample checks only), `POST /api/labs/challenges/{slug}/submit` (body `{ code | commands, claim?: boolean }`; signed-out allowed only when the challenge is `open`), `GET /api/labs/hint/{slug}/{n}`, `GET /api/labs/solution/{slug}` (only after a submission), `GET /api/labs/my-progress`.

## 5. Authoring in the portal (Admin, new "Labs" screen)

Sidebar item **Labs**: tracks on the left, challenges of the chosen track in the middle (drag to reorder, status badge), edit panel on the right.
Edit form, in plain words, in this order: Title, Difficulty, Tags, Points, **Statement**, **Starter** (a code box, or a repo builder, or a file tree builder, by kind), **Tests** (a table: name, input or rule, expected, Sample or Hidden; "Add test"), **Hints**, **Solution** (+ explanation). Buttons: **Run my solution against the tests** (calls `/verify`; shows each test green or red), **Try as learner**, **Save draft**, **Publish** (disabled until verify is all green), **Discard draft**.
Helpers that make it "easy": paste a statement with fenced code blocks; "Add test from the last run" (take the solution's output as the expected value, the author confirms it); duplicate a challenge; import a challenge from the existing GitHub assignment files (see slice L6).

## 6. Linux simulator (the new part)

A pure TypeScript module (`lib/labs/linuxSim.ts`), no browser or server dependency, so the same code runs in the page (Run) and on the server (Submit replay), and is unit-tested.
First command set (extended per course request): `pwd cd ls (-l -a) cat echo touch mkdir rm (-r) cp mv head tail wc grep (-i -n -r) find chmod chown (shown only) sort uniq cut`, redirects `> >>`, pipes `|`, `man` style `--help` one-liners. Not supported commands answer `command not found` or a clear "not available in this lab". No network, no real processes, no shell scripting in the first version (variables, loops and `if` are a later slice if a course needs them). A real in-browser Linux (v86, WebVM) is **not** proposed because it is a new package and a large download; the owner can ask for it later.

## 7. Security and abuse rules

- Admin routes check on the server for every request (`requireAdmin` / key roles); learner code never reaches admin data.
- Statement, hints and explanations render as escaped text and fenced code, never as HTML (PRD section 13 XSS lessons).
- Python **Submit** runs only in the existing sandbox worker: empty environment, no network, time and memory limits; code size capped; per-user (per-address for signed-out visitors on the open challenge) rate limit through the existing `rate_limit_take`.
- Hidden checks and the solution never appear in a response before the rule allows it; an API test asserts it (the SCP-45 / SCP-53 style signed-out probe).
- Command logs for git and linux are replayed by the same pure simulator, never executed on a real shell.
- Every admin write is audited; a lab's `version` is stored with each attempt, so editing a challenge never rewrites history.

## 8. Slices (each shipped, unit-tested and shown to the owner before the next)

| Slice | Content | Needs |
|---|---|---|
| **L1 Foundation** (BUILT 2026-12-07, see section 13) | Types, validators, `lib/labs/*` pure functions (python check runner contract, git and fs rule evaluators), admin API, `verify`, OpenAPI entries, unit tests (`LAB-UNIT-*`), API tests | no SQL, no package |
| **L2 Admin screen** (BUILT 2026-12-07, see section 14) | Labs screen: tracks, challenge form, tests table, Run my solution, Try as learner, publish and discard | no SQL, no package |
| **L3 Learner Python** (BUILT 2026-12-07, see section 15) | `/labs`, `/labs/[track]/[slug]` two-pane page, Run (browser) and Submit (server sandbox), history, hints, solution reveal, Labs item in the navigation; admin sees drafts only through "Try as learner" | **SQL step 11** (`lab_attempts`), owner runs it on QA first |
| **L4 Git labs** (BUILT 2026-12-07, see section 16) | Git workspace on the existing simulator, repo builder in the admin form, import of the existing git lab JSON | no package |
| **L5 Linux labs** (BUILT 2026-12-07, see section 17) | `linuxSim`, terminal workspace, file tree builder | no package |
| **L6 Import and reports** (BUILT 2026-12-07, see section 18) | Import existing Python assignment files from GitHub as challenges (one button, like the catalog import), attempts and pass-rate report, per-course "Practice" link on course pages | no SQL |
| **L7 Per-course shapes** (BUILT 2026-12-07 as lesson links and default shapes, see section 19) | Each course's own lab layout as the owner describes it in section 9 (new kinds only if the form cannot express it) | decided per course |

## 9. Per-course lab form (the owner fills one per course; the agent turns each into a track)

For each course, answer:
1. Course and track name; which lab kind (python, git, linux, or "new kind: ...").
2. What one challenge looks like: only a statement and code? Multi-step tasks? Files the learner must open? Provided data files?
3. How the answer is checked: output match, function calls, final state of a repo or file tree, commands used, or manual review.
4. Number of challenges at launch and their difficulty spread.
5. Scoring: points per challenge, pass mark, any streaks or badges (only if wanted).
6. Whether the course's own lessons should link to its challenges ("Practice this lesson").
7. Anything shown to learners that HackerRank does not have (instructor video per challenge, link to the lesson, discussion).

Python Foundation, Git and Linux are the first three; others are added as the owner fills this form.

## 10. Testing and documentation (Definition of done, CONSTITUTION section 10)

- Unit tests in `tests/unit/` ship with each `lib/labs/*` function (happy path, boundaries, refusals): check evaluators, validators, simulator commands, replay, score calculation, statement escaping.
- API tests: admin CRUD, `verify`, learner submit, hidden data never returned, solution refused before a submission, rate limit.
- UI specs (`ADM-LAB-*`, `LAB-UI-*`) with real typing and tapping, including phone width (real input path rule), plus a `docs/testing/prd/` entry and manual cases.
- Docs updated in the same change: OpenAPI, `docs/DATABASE.md` (step 11), `docs/FEATURES.md`, `docs/CONTENT_MANAGEMENT.md`, CONSTITUTION maintenance log, `docs/blast/` files.
- PRD section 13: the changes are checked against known issues S2 (privileged writes server-side), XSS, and the no-store API header rule (SCP-81).

## 11. Decisions (owner approved all recommendations on 2026-12-06; Q1 as amended)

| # | Question | Recommendation |
|---|---|---|
| Q1 | May visitors who are not signed in use a challenge? | **Amended by the owner:** one challenge per track is open to everyone (Run and Submit, graded, not stored); everything else needs sign-in; after a guest submits and presses Next, a sign-in dialog offers to save progress (section 3a) |
| Q2 | Linux: our own simulated shell (section 6) or a real in-browser Linux (new package, large download)? | Simulated shell |
| Q3 | Should labs inside paid courses reuse these challenges later, or stay separate? | Separate for now; link from a lesson to a challenge in slice L6 |
| Q4 | First learner slice: Python first (easiest, existing runner) or Git first (hardest to write today)? | Python first, then Git |
| Q5 | Run the SQL step 11 (`lab_attempts`) on QA when slice L3 is ready? | Yes, on QA first, production after the owner's check |
| Q6 | Points, leaderboard or badges? | Points and best score only; no public leaderboard (privacy) |
| Q7 | Who may author: owner only, or also admin keys? | Owner and admin, same as curriculum |

## 12. Open risks

- Python hidden tests run on the server, so each Submit costs compute; the rate limit and 20 s cap bound it. If usage grows we move the runner off the web tier.
- The Linux simulator is a bounded subset of a shell; each course will ask for more commands. Keep the command list in one table and unit test each.
- Learners can copy samples; open practice is not exam-grade and gives no certificate.

## 13. Slice L1 as built (2026-12-07, branch `feat/SCP-142-labs-l1`, SCP-142)

Built: `lib/labs/` (`types`, `schema`, `evaluate`, `learnerView`, `pythonGrader`, `runPython`), `lib/adminApi/labs.ts` and `labsStore.ts`, 18 admin operations (12 route files) under `/api/admin/v1/labs`, permissions `labs:read` and `labs:write`, OpenAPI entries (the contract test passes), SQL step 11a, unit tests `tests/unit/labs-core.spec.ts` (LAB-UNIT-001..021 pure, 030..034 in the real sandbox) and API tests `tests/api/admin-api-labs.spec.ts` (AAPI-LAB-001..011). No new package.

Differences from the Blueprint text above (decided while building, all small):
- **SQL 11a is needed** (section 4 correction).
- **`POST /labs/reorder` is deferred to L2.** `order` is an ordinary field of a challenge or track, changed with PATCH; the admin screen will send those updates when the author drags a row.
- **Publish verifies by itself.** `POST .../publish` runs the draft's own solution against every check and refuses (422) when any fails, so the rule does not depend on the screen disabling a button.
- **Git and Linux challenges can be authored, but `verify` and `publish` answer 422** ("needs the simulator") until slices L4 and L5, because a solution cannot be run without a simulator.
- **Open rule**: only one *published* open challenge per track is checked at publish time; open drafts are allowed (section 3a).
- **Python input()**: neither the prompt text nor the typed answer is part of the output (changed 2026-12-10, owner's decision: `labs-flexible-tests-and-code-rules.md` section 7). Run in the browser (L3) must do the same.
- **Python tamper note**: learner code and the grader share Python's modules inside the sandbox, so a determined learner could tamper with their own open-practice result. Accepted (section 12); the result line carries a one-time nonce so a printed fake line is ignored (tested).
- **Learner view** lives in one tested function (`lib/labs/learnerView.ts`): hidden expected values, hint text and the solution never appear in it (LAB-UNIT-014, 015). The learner routes themselves come in L3.

Not run here: the API specs (they need the QA database with SQL 11a, the seeded personas and a dev server). The unit suite ran in full: 428 passed, 3 skipped, 0 failed.

## 14. Slice L2 as built (2026-12-07, branch `feat/SCP-142-labs-l2`, SCP-142)

Built: sidebar item **Labs** (Content group); `/admin/labs` (tracks list with status filter, New track, a track panel with its fields, Publish / Archive / Restore, the track's challenges and "Create challenge"); `/admin/labs/{slug}` (challenge editor). Pure form logic in `lib/adminUi/labs.ts`; components `components/admin/labs/ChecksTable.tsx` and `LearnerPreview.tsx`; `LifecycleBar` takes an `allowed` list (tracks have no "move back to draft").

The editor, in plain words: About (title, difficulty, points, tags, order, **Open to everyone**), Question, What the learner starts with, Tests (one card per test: name, id, Sample or Hidden, what it checks, and its fields; Up, Down, Remove; Add sample test, Add hidden test), Hints (up to 5), Solution (+ explanation, time limit). A bar at the bottom of the screen: **Save draft**, **Run my solution against the tests** (saves only the changed fields with If-Match, then calls verify and lists every test as Pass or Fail with what came out), **Publish** (asks first; disabled while there are unsaved edits), **Discard changes**, **Archive** / **Restore**, **Delete**. The side panel **Try as learner** renders what a learner receives, built by `lib/labs/learnerView.ts` from the form as it is now (hidden answers, hint text and the solution are absent).

Decisions while building:
- **"Create challenge" starts from a small working example** of the track's kind (`starterTemplate`), so verify is green at once and the author edits from there. A unit test runs the Python example in the real sandbox.
- **Git and Linux starting states and rules are JSON boxes** with a one-line format hint; the visual repository and file tree builders stay in L4 and L5 as planned.
- **The question is shown as plain text** (whitespace kept), never as HTML; rendering code blocks nicely is part of the learner page (L3).
- Drag to reorder is not built: order is a number field on the track and on each challenge (the Blueprint's `POST /labs/reorder` stays deferred).

Tests: `tests/unit/admin-ui-labs.spec.ts` (AUI-LAB-001..010: templates valid for the server, form round trip for every kind, JSON errors named, drift guard that every screen hint is a server refusal, changes-only updates, the Python template passes in the sandbox) and `tests/ui/admin/admin-labs.spec.ts` (ADMUI-LAB-001..004: real sign-in and pages, typing and tapping; the labs API is answered by an in-test store until SQL 11a is on QA; phone width 390 fits). The sidebar spec ADMUI-UNIT-NAV-001 now lists Labs. Unit suite: 438 passed, 3 skipped; the four UI specs pass.


## 15. Slice L3 as built (2026-12-07, branch `feat/SCP-142-labs-l3`, SCP-142)

Built: **Labs** in the site navigation; `/labs` (every published Python track and its published challenges, "Free to try" on the open one, a lock on the others for guests, best score or "Solved" for signed-in learners) and `/labs/{track}/{slug}` (the two-pane challenge page of section 3; Problem, Code and Results tabs on a phone; Ctrl or Cmd+Enter runs, with Shift it submits).

- **Run** happens in the learner's browser: `public/labs/py-run-worker.js` (Pyodide 0.25 from jsDelivr in a Web Worker, so an endless loop is ended after 20 s without freezing the page) runs the **sample tests only**, with the same grader script as the server (`lib/labs/pythonGrader.ts`, now free of `Buffer` through `lib/labs/b64.ts`). Nothing from Run is trusted or stored.
- **Submit** is graded on the server against every test (`POST /api/labs/challenges/{slug}/submit`, the exam sandbox). Hidden tests come back as name and pass or fail only. Signed-in learners' attempts are saved in `lab_attempts` (**SQL step 11b**, `docs/testing/sql/step11b-lab-attempts.sql`; step 11 was already taken by the exam attempt number). Until 11b runs, Submit still grades and answers `saved: false`.
- **Guests (section 3a)**: only the open challenge; Submit is graded, never stored, and kept in the tab (`sessionStorage`, 24 hours). **Next question** or any locked challenge opens "Sign in to save your progress" (Sign in, Create account, Not now; "Not now" never skips the lock). After sign-in the kept code is sent once with `claim: true`, re-graded and saved (`components/labs/useGuestClaim.ts`).
- **Hints** one at a time (`GET /api/labs/hint/{slug}/{n}`); **solution** only for a signed-in learner with a saved submission (`GET /api/labs/solution/{slug}`); **history** (last submissions) on the page; `GET /api/labs/my-progress`.
- Rate limits on server grading (`lib/labs/learner.ts submitLimits`): signed-in 6 a minute and 60 an hour per learner; guests 3 a minute and 20 an hour per address; one grade at a time per learner or address. The limiter fails open like the others (`lib/rateLimit.ts`).
- `/labs` and `/api/labs` are public paths in `lib/routeAccess.ts`; every handler checks the session itself.
- Statements, constraints, hints and explanations are shown as text and ``` code blocks (`splitStatement`), never as HTML.

Deviations: the admin still previews drafts with **Try as learner** in the editor (L2); the learner page shows published challenges only. Git and Linux tracks stay off the learner list until L4 and L5.

Tests: `tests/unit/labs-learner.spec.ts` (LABL-UNIT-001..012: list rules, live rule, open rule, next question, Submit body, limits, saved row and progress, hints, statement splitting, kept guest answer, base64 in both places); `tests/ui/labs/labs-learner.spec.ts` (LAB-UI-001..005: real pages and editor, real browser Run with Pyodide, typing and tapping, phone width, real sign-in and one claim; the learner API is answered by an in-test store until SQL 11a and 11b are on QA); `tests/api/labs-learner.spec.ts` (LABL-API-001..008: nothing secret in the list or the challenge, locks, hints, guest Submit not saved, bad bodies, saved attempts, solution after a submission, claim re-graded, guest rate limit) written, **run after SQL 11a and 11b on QA**.

## 16. Slice L4 as built (2026-12-07, branch `feat/SCP-142-labs-l4`, SCP-142)

**Finding that changed the plan:** the Blueprint said "the existing git simulator". The git terminal in the learning page (`app/learning/[slug]/page.tsx`, `runGitCommand`) is an inline toy: random commit ids, one line of commits with no parents, no file snapshots. It cannot be replayed on the server or checked with the L1 rules. L4 therefore adds a new pure simulator, `lib/labs/gitSim.ts`, on the L1 `GitRepoState` model. The learning page's own git labs are unchanged.

- **Simulator** (`lib/labs/gitSim.ts`): commits with parents and a file snapshot each, branches, HEAD (branch or detached), index and working tree. Commit ids are a hash of the content, so the browser and the server get the same ids. Supported: `git init, status, add, commit -m / -am, log [--oneline], branch [-d|-D|-m], checkout [-b], switch [-c], merge [--no-ff] [-m]` (fast-forward, merge commit, a conflict is refused and changes nothing), `reset [--soft|--mixed|--hard] [ref|path]`, `restore [--staged]`, `rm [--cached]`, `mv`, `diff [--staged]`, `show`, and `ls, cat, echo > / >>, touch, rm, pwd, clear, help`. Anything else answers "not a git command in this lab". Limits: 300 characters a command, 100 files, 20,000 characters a file, 50 branches, 200 commands a Submit.
- **One limit of the model:** a starting repository is stored as one set of files, so every starting commit shows those files (the files of the branch the author ends on). Commits the learner makes keep their own snapshots.
- **Grading** (`lib/labs/gradeCommands.ts`): the command log is replayed from the starting repository and the git rules (L1 `evalGitRule`) and command rules are checked on the result. Run (browser, samples) and Submit (`POST /api/labs/challenges/{slug}/submit` with `{ commands }`, every test) use the same code; the server never trusts the browser's repository. A command rule names a git subcommand as `git-merge`, `git-switch`, ... (`gitSubcommands`).
- **Learner page**: Git challenges get a terminal (Enter runs, Up and Down recall), a commit graph (`components/labs/RepoGraph.tsx`, own SVG, no package; layout in `lib/labs/graphLayout.ts`) and a file list; samples are described in words (`lib/labs/describe.ts`). The command log is kept in the browser and replayed after a reload; Reset starts again. The solution shows the author's commands.
- **Admin editor**: "Build the starting repository" (a terminal on the simulator, "Use this as the starting repository", "Start from a new project"; the JSON stays under "advanced"), "Record the solution" (solve it in a terminal and keep the commands), and git rules as fields (a rule picker and only the fields that rule needs) instead of JSON. Verify and publish now work for git (`verifyDoc`).

Deviations: import of the existing git labs moves to L6 (today's git labs are markdown steps on GitHub, with no repository state to import). Merge conflicts, rebase, stash, tags and remotes are not in the first command set.

Tests: `tests/unit/labs-git.spec.ts` (LABG-UNIT-001..016: words, add and commit, refusals, branches, switching with uncommitted work, merges, deletion on one side, reset and restore, log and shell commands, limits and the L1 validator, replay, grading, descriptions, graph layout, git Submit bodies), `tests/unit/admin-ui-labs.spec.ts` (AUI-LAB-011..014: rule fields against the server validator, default rule, repository box, the git template solves itself), UI specs `tests/ui/labs/labs-git.spec.ts` (LAB-GIT-UI-001..003: typing in the real terminal, graph, Run, Submit sends the log, reload, Reset, arrow keys, phone) and `tests/ui/admin/admin-labs-git.spec.ts` (ADMUI-LAB-GIT-001: build the start, rule fields, record the solution, verify graded by the real grader), API `tests/api/admin-api-labs.spec.ts` AAPI-LAB-009 (rewritten for git verify) and `tests/api/labs-learner.spec.ts` LABL-API-009 (git Submit replayed), run after SQL 11a and 11b on QA. No SQL, no new package.

## 17. Slice L5 as built (2026-12-07, branch `feat/SCP-142-labs-l5`, SCP-142)

- **Simulator** (`lib/labs/linuxSim.ts`): pure and deterministic; the files are a map of absolute paths (folder or file with text and mode), plus the current folder, the previous one (`cd -`), home and user (taken from the starting folder, `/home/<name>`, else `learner`). Commands: `pwd cd ls (-l -a -A -F -1) cat (-n) echo (-n -e) touch mkdir (-p) rmdir rm (-r -f) cp (-r) mv head tail (-n, -N) wc (-l -w -c -m) grep (-i -n -v -c -l -r -E -F -H -h -q) find (-name -iname -type f|d -maxdepth -mindepth) chmod (octal, u+x style, -R) chown (explained, needs sudo) sort (-r -n -u -f) uniq (-c -d -u) cut (-d -f -c -s) tee (-a) whoami help man true false`, `--help` on each. Shell: pipes `|`, `> >> < 2> 2>>`, `/dev/null`, `&& || ;`, single and double quotes, `\` escapes, `~`, `$HOME $USER $PWD`, `*` `?` `[abc]` wildcards, `#` comments. Editors, sudo, network, processes, `$( )`, backquotes and `&` give a clear "not available in this lab". `rm` and `mv` refuse `/` and the folder you are in.
- **Safety and limits:** 300 characters a command, 500 files and folders, 10 folders deep, 20,000 characters a file, 200,000 in all files, 20,000 characters of output a command, 200 commands a Submit. grep patterns are a small subset (`. * [abc] ^ $`, `+ ?` with -E; no groups or `|`) run as a state set, so time is line length times pattern length (no catastrophic backtracking), and grep and find share a work budget per session, so a replay on the server always ends quickly.
- **Grading** (`lib/labs/gradeCommands.ts` `gradeLinux`, `gradeCommandLab`): the log is replayed from the starting files and the L1 file rules (`evalFsRule`) and command rules are checked on the final tree. Run (browser, samples), Submit (server, every test) and verify (author) use the same code. A starting folder that is not a folder of the starting tree is refused on save (`challengeProblems`).
- **Learner page**: Linux challenges get the terminal with a real prompt (`learner@labs:~/projects$`) and a file panel (`components/labs/FileTree.tsx`: folders and files, "you are here", a file's text and mode on click). The git terminal became the shared `components/labs/Terminal.tsx`, and `lib/labs/commandLab.ts` gives the page one interface over both simulators.
- **Admin editor**: "Build the starting files" (a terminal on the simulator; "Use these as the starting files" keeps the files and the folder you end in; "Start from an empty home folder"; the JSON and the starting folder stay under "advanced"), "Record the solution", and file rules as fields (a rule picker and only the fields that rule needs). Verify and publish now work for linux.

Deviations: `ls -l` shows no dates (the simulator has no clock); `wc` pads columns simply; no sed, awk, tar, links or scripting (later, if a course asks).

Tests: `tests/unit/labs-linux.spec.ts` (LABX-UNIT-001..013: start and prompt, cd, ls, files, folders and the folder you are in, cp and mv, text tools, grep including a hostile pattern, find, wildcards and chmod, the shell operators and refusals, limits, deterministic replay and the L1 validator, the file panel, the starting-folder rule), `tests/unit/admin-ui-labs.spec.ts` (AUI-LAB-015..018: file rule fields against the server validator, the starting files box, the linux template solves itself and one grading entry point, the shared terminal), `tests/unit/labs-git.spec.ts` LABG-UNIT-016 (learner kinds now include linux); UI specs `tests/ui/labs/labs-linux.spec.ts` (LAB-LINUX-UI-001..003: typing in the real terminal, file panel, Run, Submit graded by the real grader, reload, Reset, a wrong answer, phone) and `tests/ui/admin/admin-labs-linux.spec.ts` (ADMUI-LAB-LINUX-001: build the starting files, rule fields, record the solution with a wildcard `mv`, verify graded by the real grader); API `tests/api/admin-api-labs.spec.ts` AAPI-LAB-012 and `tests/api/labs-learner.spec.ts` LABL-API-010, run after SQL 11a and 11b on QA. No SQL, no new package.

## 18. Slice L6 plan: import and reports (2026-12-07, branch `feat/SCP-142-labs-l6`, SCP-142)

**Finding that changed the plan:** the existing labs are not HackerRank challenges. The about 52 Python assignments (`learn-python-step-by-step` on GitHub) are worksheets of several "what is the output, explain" questions with a `Solution.py` and no tests; some are Word files. The 2 git labs (`git_practicals` Day 01 and Day 02) start from an empty folder before `git init` and carry `repo-seed.json`, `expected-state.json` and `validator.json`.

**Owner decisions (2026-12-07):**
- Python: each assignment becomes a **draft** challenge: statement = the assignment text, solution = `Solution.py`, one output test made by running the solution once (no input). The owner reviews, splits or edits, then publishes. Nothing is published by the import.
- Git: teach the simulator an **empty folder before `git init`** and a branch with no commits yet, so both labs import as drafts with their checks mapped to our rules.
- Reports: an admin **Labs report** (per challenge: attempts, learners, learners who solved it, pass rate, average hints; counts only, no names) and a **"Practice this course"** link on a course page when a published track is tied to that course (`courseSlug`).

**Data shapes (no SQL, no package):**
- `GitRepoState` gains `initialized?: false` (an empty folder; only `git init`, files and help work until then). A repository may have no commits when `branches` is empty and `head` is `{ branch }` (the branch is born with the first commit).
- Two git rules: `commit-message-contains { branch, text }` (any commit on the branch) and `file-exists { path }` (the working tree).
- Import source: `data/learning-content.ts` assignments (the list the curriculum import used). Track per course and kind (`<course>-<kind>-practice`, for example `git-beginner-batch-1-git-practice`, `courseSlug` set, draft); challenge slug from the course and the title; an existing slug is left alone (never overwritten).
- Mapping, git: seed files -> starting files (a seed with commits is refused: "build it with the repository builder"); `branch` -> head-on, `minCommits` -> commit-count, `requiredCommitMessageContains` and `commit_message_contains` -> commit-message-contains, `requiredFiles` -> file-exists, `requiredCommands` and `command_executed`/`output_*` steps -> used-command (`git-<sub>`, deduplicated); `file_staged` steps and `requiredStagedFiles` are reported as not imported (a staged file is a moment, not an end state). Solution = the commands of `solution.md` when the lab has one, else of `instructions.md`: numbered steps and code-block lines starting with git, touch, echo, cat, ls, rm or pwd; a code block after "Create `file`" becomes `echo` lines. First test sample, the rest hidden.
- `POST /api/admin/v1/import/labs` (owner and admin, `import:run`): `{ courses?: string[], apply?: boolean }`. Dry run lists what would be made, without fetching. Apply fetches only `raw.githubusercontent.com` files (10 s, 200 KB each), runs the Python solutions in the existing sandbox, verifies git solutions in the simulator, creates **at most 5 challenges a call** within a 40 s budget (the route limit is 60 s; since 2026-12-08 the screen sends the ticked labs as `slugs`, 5 a call, section 21), audits each, and reports per challenge: made, exists, skipped (Word file, no solution) with notes and whether its solution passes its tests.
- `GET /api/admin/v1/reports/labs`: rows `{ challenge, track, title, attempts, learners, solved, passRate, avgHints }` from `lab_attempts` (missing table: empty with a note).
- Course page: `/courses/{slug}` shows "Practice this course" to `/labs#<track>` when a published track with published challenges has that `courseSlug`.

**Not in L6:** a link from a lesson to a challenge (Q3) stays for L7 with the per-course shapes; splitting a worksheet into questions is the owner's editing work.

**Built (2026-12-07):**
- Pure planner `lib/labs/importLabs.ts` (sources, skips, Python and git mapping, `commandsFrom`); route `app/api/admin/v1/import/labs/route.ts`; screen "Labs from the courses' data files" on `/admin/labs` (`components/admin/labs/LabsImportPanel.tsx`: Preview, then tick and "Import selected", section 21).
- Against the real data file: 56 assignments (54 Python, 2 Git); 30 are skipped (Word files, exams, no `.py` solution), so 24 Python and 2 Git import. Both Git labs pass all their imported tests in the simulator (Day 01 6 of 6, Day 02 10 of 10).
- `gitSim`: an empty folder before `git init` (every other git command answers "fatal: not a git repository"), and a branch with no commits (`status` says "No commits yet", `log` refuses, `checkout -b` renames it). The commit graph says "Run git init" or "No commits yet". The admin repository builder has "Start from an empty folder (before git init)".
- Report: `lib/labs/report.ts` (pure) and `lib/labs/reportStore.ts`; the Labs card on `/admin/reports`. The report cards now carry their title as an accessible name.
- Practice link: `practiceTrack()` in `lib/labs/learner.ts`, the catalog carries `courseSlug`, the course page loads the catalog (any error means no link) and shows "Practice this course" under the hero; `/labs` sections carry the track slug as `id` and scroll to `#track` once loaded.
- Fix found while testing: a missing `lab_attempts` table comes back from Supabase as `PGRST205`, not `42P01`; the learner store (L3) and the report now accept both (`isMissingTable`), so learners and the report do not fail before SQL 11b.
- Tests: unit `LABI-UNIT-001..019` (`tests/unit/labs-import.spec.ts`), `AUI-LAB-011` updated for the two new rules; UI `LAB-GIT-UI-INIT-001`, `LAB-PRACTICE-UI-001..002`, `ADMUI-LAB-IMPORT-001`, `ADMUI-REPORT-LABS-001..002`; API `AAPI-LABI-001..004` (`003` applies the Git course and needs SQL 11a).


## 19. Slice L7 plan: lesson links and default shapes (2026-12-07, branch `feat/SCP-142-labs-l7`, SCP-142)

**Owner decisions (2026-12-07):** scope "Lesson links + defaults" (no per-course form was filled in, so the defaults below stand until the owner fills one); the author picks the challenge of a lesson in the curriculum editor; Linux stays as it is (no course, no starter content).

**Default shapes (section 9 filled with the recommended defaults; the owner may change any of them later):**

| Course | Track and kind | One challenge | Checked by | Scoring | Lesson links |
|---|---|---|---|---|---|
| Python Foundation, Python Beginners (batches 1 and 2) | `<course>-python-practice`, python | Statement and starter code, stdin and printed output | Output match (sample and hidden tests); function calls where the lesson teaches functions | Points per challenge (10 easy, 20 medium, 30 hard), best score; no streaks or badges (Q6) | Yes, "Practice this lesson" |
| Git Beginner | `<course>-git-practice`, git | Statement and a starting repository (an empty folder for the first days) | End state of the repository; commands used only where the lesson teaches a command | Same | Yes |

Nothing new in code for the defaults: the challenge form, the import (L6) and the kinds already express them. A new kind is added only if a filled form cannot be expressed.

**Data shapes (no SQL, no package):**
- Curriculum `Lesson` gains `practice?: string`: the slug of a lab challenge. The admin API accepts it on create, on the whole-curriculum write and on `PATCH .../lessons/{id}` (`practice: null` removes it). It is not checked against Labs on save: a link to a draft or a deleted challenge is kept and simply not shown to learners.
- `toLegacy` adds `practice: { [lessonId]: slug }` to a module that has any.
- `GET /api/learning/content/{slug}` resolves each module's `practice` before it answers: a lesson keeps `{ title, href: "/labs/<track>/<challenge>" }` only when the challenge is published in a published track (the public catalog); anything else is dropped. The learner never sees a draft's title or slug. The draft preview resolves the same way (it shows what learners will see).
- Learning page: the Details tab of a lesson with a resolved link shows "Practice this lesson: <title>", opening the challenge in a new tab.
- Curriculum editor: an optional "Practice challenge (Open Labs)" picker in the lesson panel, listing every challenge with its track and status, with the hint that learners see the link only once the challenge is published.

**Built (2026-12-07):** `Lesson.practice` in `lib/adminApi/curriculum.ts` (create, whole write, patch with `null` to remove; `toLegacy` emits the map), `resolvePractice()` in `lib/labs/learner.ts` used by `GET /api/learning/content/{slug}` (Labs errors mean no links), the "Practice this lesson" box in the Details tab of `app/learning/[slug]/page.tsx`, the picker and its note in `components/admin/curriculum/LessonPanel.tsx` (`practiceOptions`, `practiceNote` in `lib/adminUi/labs.ts`), OpenAPI `Lesson`, `LessonCreate`, `LessonUpdate`. Tests: unit `LABK-UNIT-001..006` (`tests/unit/labs-lesson-links.spec.ts`); UI `ADMUI-LAB-PRAC-001..002` (real curriculum API on QA; 002 proves the real content route drops a draft link and its name) and `LAB-PRAC-UI-001` (the page with a resolved link). `docs/CONTENT_MANAGEMENT.md` explains the picker.

## 20. Fixes after the production import (2026-12-08, SCP-144, SCP-145)

- A challenge is on `/labs` only when the challenge **and** its track are published, and a track only when it holds a published challenge (`catalogView`). Publishing one never publishes the other. The import creates draft tracks, so after publishing challenges the owner saw an empty `/labs`. The challenge editor now shows a note while the track is a draft or archived (before Publish: "publishing this challenge is not enough"; after: "learners cannot see this challenge yet"), with a link to the Labs page; the track panel says how many published challenges wait for the track, or that a published track has no published challenge yet. Nothing changes on the server.
- Statement text wraps long words, so a divider line such as `=====` or a long link no longer pushes the challenge page sideways on a phone.

## 21. Choose what to import and clearer import states (2026-12-08, branch `feat/SCP-142-labs-import-select`, SCP-142)

Blueprint: [labs-import-and-preview.md](labs-import-and-preview.md) sections 2 and 3 (approved 2026-12-08, with "send in calls of 5" chosen).

- `POST /api/admin/v1/import/labs` takes `slugs?: string[]` (1 to 5) with `apply: true`: only those labs are made; the others are listed as `create`. Slugs without apply, unknown slugs and more than 5 are refused with 400 (`importRequestProblem` in `lib/labs/importLabs.ts`).
- Screen: a checkbox on every "Ready to import" row, "Select all ready to import" and a "Show course" filter; "Import selected (n)" sends the ticks in calls of 5, one after another, with "Importing 6 to 10 of 13", and stops at a failed call (what was made stays made). The answers are merged so a lab made by an earlier call keeps its state (`importBatches`, `importProgress`, `mergeImport` in `lib/adminUi/labs.ts`).
- States: Ready to import, Imported (ready to publish), Imported (needs tests), Already in Labs, Not imported, Import failed, each with its next step and a "What the states mean" legend (`importState`, `IMPORT_LEGEND`). The worksheet note every Python lab gets (`WORKSHEET_NOTE`) is shown once above the table. Imported and existing rows link to their editor.
- Tests: LABI-UNIT-018 and 020..023, AAPI-LABI-005 (AAPI-LABI-003 now checks draft status only for what its run made, since QA holds published Git labs), ADMUI-LAB-IMPORT-001..002.

## 22. Labs learner preview (2026-12-08, branch `feat/SCP-142-labs-learner-preview`, SCP-142)

Blueprint: [labs-import-and-preview.md](labs-import-and-preview.md) section 4 (approved 2026-12-08, "list plus the real challenge page with the draft").

- `/preview/labs` (admin only, under `app/preview/layout.tsx`): every track and challenge of a learner kind, drafts and archived ones included, in `/labs` order; anything learners do not see says why (`previewCatalog`, `challengePreviewNote` in `lib/labs/preview.ts`, read by `loadPreviewCatalog`). A live challenge whose draft differs from its published copy says learners see the published one.
- `/preview/labs/{track}/{slug}`: the real learner page (`components/labs/LabChallenge.tsx`, shared with `/labs/{track}/{slug}`) on the DRAFT, read from `GET /api/labs/challenges/{slug}?draft=1`: admin only (403 for a guest or learner, never a fallback; 404 for an unknown slug), the same learner shape (hidden expected output, hint text and the solution left out) plus `preview: { status, live, note }`. Run works in the browser; Submit (and its shortcut), hints, the solution and the guest claim are off; nothing is sent; code is kept under `labs:preview:` keys, apart from the learner's.
- Links: "Preview Labs as a learner" in the `/admin/labs` header and "Open as learner" in the challenge editor (both open a new tab; the editor's link shows the saved draft).
- Tests: LABP-UNIT-001..003, LABP-API-001..003, LABP-UI-001..004.


## 23. Deliberate errors in worksheet solutions (2026-12-08, branch `feat/SCP-142-import-drop-demo-errors`, SCP-142)

Owner request after production: Day 01's solution ends with `print(Shivam)` ("remove the quotes and see the error"), so the imported solution stopped on a NameError, failed its own test and could not be published. The owner chose to have the import leave such lines out.

- The import runs the solution once (`runSolutionOnce` in `lib/labs/importRun.ts`), wrapped by `withErrorLines` so an error reports the top-level statement that raised it (a whole `for` or `def`, so the file stays valid). That statement is commented out with a note ("Left out of the graded answer by the import: this shows an error on purpose (...). Try it with Run.") and the solution runs again, at most 3 times (`dropDemoErrors`, `commentOutStatement` in `lib/labs/importLabs.ts`).
- The lines are only left out when the solution then passes. If an error stays, or it is input() with no input (EOFError), or a missing module (a worksheet that expects a second file), the original solution is imported as before and the row says "Imported, needs tests". This keeps prose pasted as code (Day 02's `b * c = 3 * 2 = 6`, curly quotes) untouched.
- A challenge with lines left out gets a row note per line ("a deliberate error was left out of the graded answer: line 50 (NameError ...); check the solution and the statement") and one line at the end of its statement telling learners those lines are for trying with Run.
- On the 50 Python worksheets of `data/learning-content.ts` (checked 2026-12-08): 27 passed before, 31 after. The four changed are Day 01 of both batches (`print(Shivam)`) and Day 25 / batch 2 Day 21 (`Math.add()` with no arguments, showing that Python has no method overloading). The other 19 still need tests by hand: input() worksheets, two that import `file1`, and two with pasted prose.
- The import never overwrites: drafts already imported keep the failing solution. Delete such a draft and import it again, or comment the line out in the editor.
- Tests: LABI-UNIT-024..028 (`tests/unit/labs-import-demo-errors.spec.ts`; 028 runs the real Python sandbox).

## 24. Publish always publishes, failing tests shown in the portal (2026-12-08, branch `feat/SCP-142-publish-with-failing-tests`, SCP-142)

Blueprint: [labs-publish-with-failing-tests.md](labs-publish-with-failing-tests.md) (approved 2026-12-08). This replaces the earlier rule that Publish refuses a challenge whose own solution fails a test.

- **Publish** (`challengeAction` in `lib/adminApi/labsStore.ts`) still runs the solution against every test (`verifyDoc`), but publishes whatever the result. It stores `publishCheck` on the document: `{ at, passed, total, failing (at most 10 names), error? }`. A solution that times out or cannot be run is published too, with `error` (`publishCheckOf`, `publishDoc` in `lib/adminApi/labs.ts`). The audit note records passed/total.
- **Still refused (422):** an archived challenge, a challenge in an archived track, a second open challenge in a track, and a body that does not match the schema (for example, no tests).
- **The portal:**
  - the challenge editor shows a red alert, "Published. 1 of 1 test fails with your solution: …";
  - the track's challenge list on `/admin/labs` and the Labs learner preview show a "⚠ 1 of 1 test fails" mark (`publishCheckText` in `lib/adminUi/labs.ts`, `failingMark` in `lib/labs/preview.ts`);
  - a draft never shows a result.
- **The publish dialog** says the challenge is published either way. The import legend no longer says Publish refuses "needs tests" labs.
- **Learners** are not sent `publishCheck`: `learnerChallenge` builds its answer field by field from the published body.
- **Tests:**
  - new: LABPC-UNIT-001..005 (005 in the real Python sandbox), ADMUI-LAB-PUBCHK-001;
  - AAPI-LAB-006, 007, 009 and 012 now expect 200 with `publishCheck`;
  - an archived challenge's publish is still 422 (in AAPI-LAB-010).

## 25. Technology tabs on /labs (2026-12-08, branch `feat/SCP-142-labs-catalog-tabs`, SCP-142)

Blueprint: [labs-catalog-tabs.md](labs-catalog-tabs.md) (approved 2026-12-08).

- **`/labs` tabs:** Python, Git, Linux, Docker, Kubernetes and SQL.
  - A tab with no live challenge is greyed ("Coming soon", disabled). Docker, Kubernetes and SQL have no lab kind yet, so they stay greyed.
  - The chosen tab is in the address (`?tab=git`).
  - `/labs#{track}` ("Practice this course") opens that track's tab and scrolls to it, also when only the hash changes.
- **Each tab shows:**
  - a header card ("Questions", "Free to try" and "Sign in to open" for guests; "Solved x/y" and "Free to try" when signed in);
  - pills that jump to a track, and a search by title or tag;
  - one table per track: status ring, tick or dashed ring for tried; challenge with "Free to try" or a lock; difficulty; points or best/points;
  - a progress ring split by difficulty.
- **Rules:** `lib/labs/catalogTabs.ts` (`labTabs`, `initialTab`, `tabStats`, `filterTracks`, `trackSolved`, `rowStatus`). No API change; access rules are unchanged.
- **Tests:**
  - new: LABTAB-UNIT-001..006, LABTAB-UI-001..006;
  - PRD-LAB-001 (prod) now opens each track's tab first.

## 26. One table per question level (2026-12-08, branch `feat/SCP-142-labs-level-tables`, SCP-142)

Blueprint: [labs-level-tables.md](labs-level-tables.md) (approved 2026-12-08, Option A).

- **The level is the difficulty.** On `/labs`, each track is split into an Easy, a Medium and a Hard table, in that order (`levelTables` in `lib/labs/catalogTabs.ts`).
  - A level with no question gets no table, and the track's own order is kept inside each level.
  - Each table has a caption ("Medium · 3 questions", plus "1 / 3 solved" when signed in). The search runs first, so a level it empties disappears.
- **Setting a question's level:** use the Difficulty field in the challenge editor, then publish. The import makes every challenge Easy, so imported tracks show one Easy table until their difficulties are set.
- **Tests:** new LABTAB-UNIT-007..008 and LABTAB-UI-007. No API change, no SQL, no new package.

## 27. The challenge page as a full-screen workspace (2026-12-08, branch `feat/SCP-142-labs-challenge-layout`, SCP-142)

Blueprint: [labs-challenge-layout.md](labs-challenge-layout.md) (approved 2026-12-08).

- **Slim lab bar** in place of the site Navbar, on `/labs/{track}/{slug}` and its admin draft preview:
  - the logo;
  - the track's name (to `/labs#{track}`);
  - ‹ and › to the neighbouring questions (`neighbours` in `lib/labs/workspace.ts`), greyed at the ends;
  - "Free to try";
  - Sign in (the sign-in dialog) or the account button.
  - The site's top banners are not shown on this page.
- **Left panel:** Question, Solution and Submissions tabs.
  - Question: title, difficulty and points pills, statement, constraints, samples, hints one at a time.
  - Solution: unchanged gate.
  - Submissions: up to 20.
- **Divider:** resizes the panels by mouse, or by the arrow, Home and End keys (`role="separator"`). The question panel stays between 25% and 65% (it starts at 40%), and the width is kept in localStorage `labs:split`.
- **Right panel:**
  - a toolbar with the kind ("Python", "Git terminal", "Linux terminal"), Hint (opens the next hint in the Question tab) and Reset (icon);
  - the editor or terminal filling the height;
  - a Console (results, "Next question") that opens on Run or Submit and closes from the Console button;
  - Run and Submit in the bottom bar.
- **Phone:** Problem, Code (or Terminal) and Console tabs, with Run and Submit fixed at the bottom. The phone's last tab is now "Console" (was "Results").
- **Editor fix found by the tests:** the editor is uncontrolled (`defaultValue` and `onMount`). Passing `value` back on every keystroke let a late render undo fast typing and move the cursor. The page sets the text only on load and Reset.
- **Fresh state per question:** the page wrappers key `LabChallenge` by `track/slug`, so moving with ‹ › starts the next question fresh.
- **Tests:**
  - new: LABWS-UNIT-001..005, LABWS-UI-001..006;
  - updated: LAB-UI-004 and LAB-UI-005, LABP-UI-002, and PRD-LAB-005 (the Console tab).

## 28. Every lab open; solutions 2 free per track, then bought with points (2026-12-08, branch `feat/SCP-142-labs-open-and-solution-points`, SCP-142)

The owner's request: "any lab will be free anytime; only the solution view is allowed twice per track; points earned in labs or XP can buy more". See [labs-open-and-solution-points.md](labs-open-and-solution-points.md).
- **Locks gone:** every published challenge opens, Runs and Submits for guests too. `canOpen` and `openConflict` are removed.
- **Solutions:** they still need the learner's own saved submission. Then 2 are free per track, and after that each costs 30 points from course XP + lab best scores − spent.
  - `lib/labs/solutionPoints.ts`;
  - `POST /api/labs/solution/{slug}/unlock`;
  - `solutionAccess` on the challenge and on the Submit answer;
  - the atomic SQL function `lab_unlock_solution` (step 12).
- **Tests:**
  - new: LABSOL-UNIT-001..009, LABL-API-011 (skips until step 12 runs on QA), LAB-UI-006..007, PRD-LAB-010;
  - updated: LAB-UI-001..005, LABTAB-UI-001/004/005, LABWS-UI-001, AAPI-LAB-008, ADMUI-LAB-001, PRD-LAB-001/002/004/005.
