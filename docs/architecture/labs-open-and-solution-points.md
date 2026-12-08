# Labs: every lab open to everyone; solutions 2 free per track, then bought with points (Blueprint, APPROVED, built)

Status: proposed and approved 2026-12-08 ("approved, go with your recommendations": section 4 decisions 1 to 5 as recommended), built on `feat/SCP-142-labs-open-and-solution-points`. Part of SCP-142 (Open Labs). It replaces rule 3a of [open-labs.md](open-labs.md) (one "open to everyone" challenge per track) and builds on the idea in [labs-challenge-layout.md](labs-challenge-layout.md) section 7.

Owner request (2026-12-08): "I don't want Day 01 to be free. Any lab will be free anytime; only the solution view is allowed twice per track. They can use the points they earn in labs, or their XP points, to view a solution if they need to."

## 1. Today

- **Opening a lab:** one challenge per track can be "open to everyone". It is the only one a guest can open, Run and Submit; every other challenge needs sign-in (`canOpen` in `lib/labs/learner.ts`, the lock on `/labs`, the 401 from `GET /api/labs/challenges/{slug}`).
- **The solution:** it opens for any signed-in learner who has a saved submission of that challenge (`/api/labs/solution/{slug}`), with no limit.
- **Course XP** (`user_stats.total_points`) is recalculated from scratch on each sync (`/api/xp/sync`: 10 per video watched, 50 per assignment). Deducting from it would be undone by the next sync.
- **Lab points:** the best score per challenge, kept in `lab_attempts`.
- **The daily streak** (`user_stats.current_streak`) is counted, but earns no XP.

## 2. Blueprint

- **North Star:** anyone can open and practise every lab. A signed-in learner may open 2 solutions per track for free, and after that buys a solution with points earned in labs and courses.
- **Integrations:**
  - Clerk: as today.
  - Supabase: one new table and one new function (SQL step 12, which the owner runs on QA, then on production).
  - No new package and no new env var.
- **Source of truth:**
  - `content_docs` for the labs;
  - `lab_attempts` for lab points;
  - `user_stats.total_points` for course XP;
  - **new `lab_solution_unlocks`** for which solutions a learner has opened, and at what cost.
- **Delivery:** `/labs`, the challenge page's Solution tab, and the learner API.

### Rules

1. **Every published lab is open to everyone,** guests included: they can open, Run and Submit it.
   - Sign-in is still needed to save progress and history, and to open solutions.
   - The "Open to everyone" field disappears from the editor. The stored `open` value is ignored, so nothing needs migrating. The "Free to try" badges and the locks on `/labs` go away.
2. **A solution opens only after the learner's own saved submission of that challenge,** as today.
3. **Free solutions:** each signed-in learner may open **2 solutions per track** for free.
4. **Paid solutions:** after the 2 free ones, a solution costs **P points** (owner decision 1).
   - **Balance** = course XP (`user_stats.total_points`) + lab points (the sum of the best score per challenge) − the points already spent on solutions.
   - Opening a solution with too few points is refused. The page shows the price and the balance.
5. **A solution once opened stays opened** for that learner. Opening it again never costs anything.
6. **The spend is atomic:** a database function checks the balance and records the unlock in one step. Two tabs cannot overspend, and a solution is never paid for twice (unique learner + challenge).

### Data shapes

```sql
-- SQL step 12 (docs/testing/sql/step12-lab-solution-unlocks.sql)
create table lab_solution_unlocks (
  user_id text not null, challenge_slug text not null, track_slug text not null,
  cost integer not null check (cost >= 0),            -- 0 = one of the 2 free ones
  created_at timestamptz not null default now(),
  primary key (user_id, challenge_slug)
);
-- lab_unlock_solution(user, challenge, track, price, free_per_track, earned) -> { unlocked, cost, balance } or { refused: 'points' }
-- (locks the learner's rows; free if fewer than free_per_track free unlocks in the track; else needs earned - spent >= price)
```

```ts
// lib/labs/solutionPoints.ts (pure, unit-tested)
export const FREE_SOLUTIONS_PER_TRACK = 2;
export const SOLUTION_PRICE = P;                       // owner decision 1
export type SolutionAccess =
  | { state: "signed-out" } | { state: "submit-first" }
  | { state: "unlocked" }                              // already opened: show it
  | { state: "free"; freeLeft: number }                // opening uses one of the free ones
  | { state: "buy"; price: number; balance: number }   // enough points
  | { state: "short"; price: number; balance: number };// not enough points
export function solutionAccess(input: { signedIn: boolean; submitted: boolean; unlocked: boolean; freeUsedInTrack: number; balance: number }): SolutionAccess;
export function pointsBalance(courseXp: number, labBest: number[], spent: number[]): number;
```

**API:**
- `GET /api/labs/solution/{slug}` returns the solution only when it is unlocked. Otherwise it answers 403 with `{ access: SolutionAccess }`.
- New `POST /api/labs/solution/{slug}/unlock` spends a free unlock or points, then returns the solution.
- The challenge answer gains `solutionAccess`, so the Solution tab can explain the state before any click.

**Solution tab, by state:**
- "Submit your own answer first"
- "Open the solution (free, 2 left in this track)"
- "Open the solution for 30 points (you have 140)"
- "You need 30 points, you have 10. Earn points by solving labs or watching course videos."

### What else changes

- **`/labs`:** no locks and no "Free to try". The guest tiles become "Questions" and "Sign in to save your progress".
- **The challenge page:** no lock screen; every challenge opens.
- **The guest sign-in dialog** after Submit stays, so a guest can keep their answer.
- **Admin:**
  - the editor loses the open field;
  - the track list loses the "Open" column;
  - the learner preview stops showing "Open to everyone".
  - Each learner's unlocks show nowhere yet (owner decision 5).
- **Server load:** guests can now Submit every challenge, not just one per track. Python Submits run on the server.
  - The existing per-person and per-IP submit limits (`rate_limit_take`) still apply.
  - Watch the limits after release.

## 3. Tests (ship with the code)

- **Unit:**
  - `solutionAccess` in every state and at the edges (exactly 2 free used, balance equal to the price);
  - `pointsBalance`;
  - `canOpen` is always true;
  - the catalog no longer locks.
- **API (QA, after SQL step 12):**
  - a guest opens and submits any challenge;
  - the first two solutions in a track are free;
  - the third costs P and lowers the balance;
  - "short" is refused;
  - a repeat open is free;
  - two parallel unlocks never overspend;
  - other tracks have their own 2 free.
- **UI:**
  - `/labs` without locks;
  - the Solution tab's four states;
  - the unlock flow;
  - existing specs updated (locks, "Free to try", the PRD-LAB free-question checks).
- **Screenshots** to the owner before the PR.

## 4. Decisions for the owner

1. **Price of a solution after the 2 free ones:** 30 points (recommended: about one medium lab, or three course videos), or another number?
2. **Balance:** course XP and lab points together, in one balance (recommended, as you described). Or lab points only?
3. **Daily sign-in XP:** add a daily sign-in bonus now, for example +5 XP per day of streak? Or later, in its own change (recommended, as it changes the course XP rule too)?
4. **Guests:** guests open, Run and Submit every lab without an account (recommended, "free anytime"). Or must they sign in after the first one?
5. **Admin view of unlocks:** not now (recommended), or a column in the learner's progress screen?

## 5. Owner decisions (2026-12-08) and what was built

Decisions: price **30** points; one balance (course XP + lab points); daily sign-in XP later, in its own change; guests open, Run and Submit every lab; no admin view of unlocks yet.

Built as above, with these details:
- **Course XP is counted live** from `video_progress` and `assignment_progress` (`lib/xp.ts`, the same rule `/api/xp/sync` now uses), not read from `user_stats.total_points`: a learner who never opened the dashboard would otherwise have 0.
- **One more state, `unavailable`:** until SQL step 12 has run, the Solution tab says "Solutions are not available yet", the unlock route answers 503 and nothing is charged. Before this change, a learner with a submission could open every solution; between deploying and running step 12, nobody can open one.
- **Guests:** after a Submit, Next offers sign-in to keep the answer, and "Not now" moves on. There is no lock anywhere.
- **Admin:** the editor's open checkbox, the track list's Open column, the one-open-per-track Publish refusal (`openConflict`) and the preview badges are gone. The API still accepts `open` and ignores it.
- **The order of the SQL and the deploy:** run `docs/testing/sql/step12-lab-solution-unlocks.sql` on QA, then on production, before or right after the deploy. Both orders are safe.
