# Labs: choose what to import, clearer import states, Labs learner preview (Blueprint, APPROVED)

Status: approved by the owner 2026-12-08 with both recommended decisions (calls of 5; list plus the real challenge page with the draft). Slice 1 built on `feat/SCP-142-labs-import-select` (open-labs.md section 21, PR #183, merged); slice 2 on `feat/SCP-142-labs-learner-preview` (open-labs.md section 22). Follows the owner's review of the production import (items 1, 3 and 4 of 2026-12-08; items 2 and 5 were answered, and 5 was fixed by SCP-144). Part of SCP-142 (Open Labs); context in [open-labs.md](open-labs.md) sections 18 and 20.

## 1. Blueprint

- **North Star:** the owner imports exactly the labs they pick, understands each result at a glance, and sees `/labs` as a learner will, drafts included, before publishing.
- **Integrations:** Supabase (`content_docs`, as today), Clerk (admin check). No new service, no SQL, no new package, no new env var.
- **Source of truth:** `data/learning-content.ts` for what can be imported (`labSources`); `content_docs` kinds `lab_track` and `lab_challenge` for what exists.
- **Delivery:** the admin Labs screen (`/admin/labs`), the import API, and a new admin-only page `/preview/labs`.
- **Rules:** the import never overwrites a lab; at most 5 are created per call (the Python runs are slow); the preview is read-only and admin-only; learners never receive a draft (the SCP-45 / SCP-53 rule).

## 2. Part A: choose what to import

Today "Import the next 5" takes the next five in course order. Instead:

- The Preview table gets a checkbox on every row that can be imported (state "Ready to import"), a "Select all" box, and a course filter.
- **Import selected (n)** imports the ticked rows. More than 5 ticked: the screen sends them in calls of 5, one after another, showing "Importing 6 to 10 of 13", and stops on the first failed call (what was created stays created).
- "Import the next 5" goes away from the screen; the API keeps working without `slugs` for scripts.

API change, `POST /api/admin/v1/import/labs`:

```ts
// request (new optional field)
{ apply?: boolean; courses?: string[]; slugs?: string[] }   // slugs: 1 to 5 lab slugs from the Preview; only with apply
// answer: unchanged ({ dryRun, created, remaining, results[] })
```

- `slugs` with `apply: true`: only those labs are created; a slug that already exists or is skipped is reported as such, never created.
- A slug that is not in the data file is refused with 400 and the unknown slugs named. More than 5 slugs is a 400.
- `slugs` without `apply` is a 400 (a preview always lists everything).

## 3. Part B: clearer states and notes

| Today | New label | Next step shown |
|---|---|---|
| Will be created as a draft | Ready to import | Tick it and import |
| Created as a draft, solution passes | Imported, ready to publish | Review the statement, then publish |
| Created as a draft, solution does NOT pass yet | Imported, needs tests | Add tests with input, then publish |
| Already in Labs (left alone) | Already in Labs | Nothing |
| Skipped | Not imported | The reason |
| Failed | Import failed | The error |

- Each state name links to a short legend under the table (the meanings the owner asked about on 2026-12-08).
- The "worksheet of several questions" note, which every Python lab gets, moves from each row to one line above the table, so row notes are only what is special about that lab.
- Each imported row links to its challenge editor.

## 4. Part C: Labs learner preview

- New admin-only page `/preview/labs`, under the existing `/preview` guard (`app/preview/layout.tsx`): every non-archived track and challenge, drafts included, laid out like `/labs`, with a status badge and, for anything learners do not see, why (track draft, challenge draft, no published copy; the SCP-144 rules).
- Each challenge opens `/preview/labs/{track}/{slug}`: the real learner page with the **draft** copy, read from `GET /api/labs/challenges/{slug}?draft=1` (admin only, 403 for anyone else, never a fallback, as in [learner-draft-preview.md](learner-draft-preview.md)). Run works in the browser on the sample tests; Submit, hints and the solution are switched off and say "Preview: nothing is saved".
- Links: "Preview Labs as a learner" in the `/admin/labs` header and "Open as learner" in the challenge editor. The sidebar's "Learner preview" stays the course preview.

Draft answer shape: the same `LearnerChallenge` as today (`lib/labs/learnerView.ts`), built from the draft body, plus `preview: true`. Hidden tests, hints and the solution stay out, as for learners.

## 5. Tests (ship with the code)

- Unit: `slugs` parsing and refusals; `importBatches(selected, 5)`; the new state labels and next steps; the preview's "why hidden" text; the draft learner view keeps hidden tests, hints and the solution out.
- API: `slugs` creates only those (and at most 5); unknown slugs 400; `?draft=1` is 403 for a learner and a guest, 200 for the admin; the public catalog never lists a draft.
- UI: tick 7 rows, import in two calls with the progress line; legend and notes; `/preview/labs` shows drafts with the reason; a guest and a learner are sent away from `/preview/labs`; the preview challenge page runs and cannot submit.

## 6. Slices

1. Part A and Part B (one PR: the import screen and API).
2. Part C (one PR: the preview page, the draft API, links).

## 7. Decisions for the owner

1. More than 5 ticked: send in calls of 5 automatically (recommended), or allow at most 5 ticked at a time.
2. Preview depth: the list and the real challenge page with the draft (recommended), or the list only (each challenge opens the editor's "Try as learner" box).
