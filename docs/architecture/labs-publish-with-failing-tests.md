# Labs: Publish always publishes, failing tests are shown in the admin portal (Blueprint, APPROVED)

Status: approved by the owner 2026-12-08 with both recommendations (a solution that cannot be run is published too, marked "not run"; the refusals in section 3 stay). Built on `feat/SCP-142-publish-with-failing-tests` (open-labs.md section 24). Owner request (2026-12-08): "whether the solution fails or passes, if I publish, it must be published; on the admin portal there can be a notification or symbol with the number of tests failed." Part of SCP-142 (Open Labs). Changes the rule in [open-labs.md](open-labs.md) that Publish refuses a challenge whose own solution fails a test (`challengeAction` in `lib/adminApi/labsStore.ts`).

## 1. Blueprint

- **North Star:** Publish always puts the challenge live. The admin portal shows clearly how many of its tests the solution fails, so the owner can fix them later.
- **Integrations:** Supabase (`content_docs`, as today), Clerk (admin check). No new service, no SQL, no new package, no new env var.
- **Source of truth:** the challenge document in `content_docs` (kind `lab_challenge`). It gains the result of the check made at Publish.
- **Delivery:** the publish API answer, the challenge editor, the track's challenge list on `/admin/labs`, and the Labs learner preview.
- **Rules:**
  - Publish still runs the solution against every test, but never refuses because of the result.
  - Learners see nothing of the result.

## 2. What changes

Data (added to the stored challenge, no SQL: `doc` is JSON):

```ts
// ChallengeDoc gains:
publishCheck: {
  at: string;                 // when Publish ran it (ISO time)
  passed: number; total: number;
  failing: string[];          // names of the failing tests, at most 10
  error?: string;             // the solution could not be run (timeout, invalid Python): passed 0
} | null                      // null: published before this change, or never published
```

- **Publish** (`POST .../challenges/{slug}/publish`):
  - It runs the check and publishes in every case, saving `publishCheck` with the published copy.
  - The answer carries `publishCheck`, and the audit note records passed/total.
  - A solution that times out or is not valid Python is also published, with `error` set.
- **The editor:**
  - The publish dialog's wording changes to: "Your solution is run against every test and the result is shown here; the challenge is published either way."
  - After publishing, a note shows the result, e.g. "Published. 1 of 1 tests fails: Prints the expected output". It stays on the page while `publishCheck` has failures.
- **The track's challenge list on `/admin/labs`:** a warning mark with the count next to the status, e.g. "⚠ 1 of 1 tests fail".
- **Labs learner preview:** the same mark in the list (admin only).
- **Learners:** no change. They see the published challenge; the check result is never sent to them.

## 3. What Publish still refuses

These would break the learner page or another rule, so they stay:

- an archived challenge, or a challenge in an archived track;
- a second open (free) challenge in the same track;
- a challenge that does not match the schema (for example, no tests at all).

## 4. Risk the owner accepts

When the solution fails a test, learners may not be able to pass that test either, so the challenge's full points may be out of reach until the test or the solution is fixed. The warning in the portal is there for that.

## 5. Tests (ship with the code)

- **Unit:**
  - Publish keeps the check result (pass, fail, could not run).
  - The warning text and count.
  - The learner view never contains `publishCheck`.
- **API on QA:**
  - Publishing a challenge whose solution fails returns 200, the challenge is live, and `publishCheck` shows the failures.
  - The refusals in section 3 still return 422.
- **UI:** the dialog wording; the note in the editor after publishing; the mark in the track list. Screenshots shown to the owner.

## 6. Decisions for the owner

1. **A solution that cannot be run at all** (it times out, or is not valid Python): publish it too, with "could not be run" shown (recommended, since it matches "it must be published"), or still refuse that one case?
2. **The rules in section 3 that stay:** keep them (recommended), or should any of them also be dropped?
