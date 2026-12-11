# Labs: several tables per track, one per question level (Blueprint, APPROVED)

Status: approved by the owner 2026-12-08 with Option A (level = difficulty). Built on `feat/SCP-142-labs-level-tables` (open-labs.md section 26). Part of SCP-142 (Open Labs). Follows [labs-catalog-tabs.md](labs-catalog-tabs.md) section 7.

Owner request (2026-12-08): "now add multiple tables per track by question level."

## 1. What exists today

- Every challenge already has a **difficulty**: Easy, Medium or Hard. The editor sets it, and it shows as a coloured column.
- **The import sets every challenge to Easy** (`base` in `lib/labs/importLabs.ts`). Both published Python challenges on production are Easy, and so are all the drafts.
- No other "level" field exists.

So whatever "level" means, the levels of the imported labs have to be set in the editor once.

## 2. Two ways to define the level

**Option A: the level is the difficulty (recommended).**
- A track's questions are split into an **Easy**, a **Medium** and a **Hard** table, in that order. An empty level gets no table.
- No new field, no schema change. Set a question's level with the Difficulty field the editor already has.
- The difficulty column stays in the rows, so a table can be read alone.

**Option B: a new free "level" name per question.**
- The editor gets a "Level" text field (for example "Level 1: Basics", at most 60 characters). Questions with the same level name share a table. Tables come in the order their first question appears in the track.
- Questions without a level go into one last table, "More questions". A track where no question has a level stays one table, as today.
- This needs the field in `ChallengeBody`, the schema, the editor, the admin API description and the learner list. The import leaves it empty.
- More flexible (any names, any number of levels), but it is a second label next to difficulty that has to be kept in step with it.

## 3. Blueprint (for Option A)

- **North Star:** inside a track, the questions are grouped into one table per level, easiest first.
- **Integrations:** none new. The page reads `GET /api/labs/tracks`, which already sends `difficulty`. No SQL, no new package, no new env var.
- **Source of truth:** `content_docs`, the published challenge's `difficulty`.
- **Delivery:** `/labs`.

**Shape** (pure, in `lib/labs/catalogTabs.ts`, unit-tested):

```ts
export type LevelTable = { level: Difficulty; label: string; challenges: CatalogChallenge[] }; // label: "Easy" | "Medium" | "Hard"
export function levelTables(track: CatalogTrack): LevelTable[]; // easy, medium, hard order; empty levels left out; the track's own order kept inside each
```

**The page:**
- **Heading area:** the track keeps its heading, description and solved bar.
- **One table per level:** each has a small caption ("Easy · 3 questions", plus "1 / 3 solved" when signed in), coloured like its difficulty.
- **Search:** filters inside the tables. A level table left empty by the search is hidden.
- **Unchanged:** the header card, the progress ring, the tabs and every access rule.

## 4. Tests (ship with the code)

- **Unit:**
  - the order of the levels;
  - empty levels are left out;
  - the order inside a level follows the track;
  - a track with one level gives one table;
  - the search combined with the levels.
- **UI:** update LABTAB-UI tests for the level captions (chromium, webkit, phone). PRD-LAB-001 already finds rows inside the track's section, so it needs no change.
- **Screenshots** shown to the owner before the PR.

## 5. Decision for the owner

1. **Level** = the difficulty: Easy, Medium and Hard tables (Option A, recommended; nothing new to fill in beyond setting the difficulty). Or a new free level name per question (Option B)?

## 6. Day tables (owner request, 2026-12-10)
- A track in which any title starts with "Day NN" is shown as one table per day, in day number order, instead of the level tables. Questions with no day go into a last table, "More questions".
- Other tracks keep the level tables. Each row still shows its difficulty.
- Read from the title only (`trackTables`, `lib/labs/catalogTabs.ts`): no new field, no SQL.

## 7. Collapsed days with topic names (owner request, 2026-12-11)
- Each day table is closed except one: the first with an unsolved question (a guest: the first). All solved: all closed. The header is a button; the count and "solved" stay visible when closed.
- A search opens every matching day; clearing it returns to what the learner had opened or closed. Level tables do not collapse.
- The header shows the topic instead of "Day NN" for tracks listed in `lib/labs/dayTopics.ts` (names from the folders of `shivamnamdev/learn-python-step-by-step`). Other tracks, or an unlisted day, keep "Day NN". Row titles are unchanged.
- The topics live in code (no SQL, no admin screen): a new course or a renamed topic needs a code change.

## 8. No day in the titles learners see (owner request, 2026-12-11)
- Many learners take no course, so the "Day NN.MM:" prefix is not shown: the Labs list, the lab page and "Practice this lesson" get the short title (`splitDayTitle`, `lib/labs/dayTitle.ts`).
- Stored titles keep the prefix (admin screens show it; the day groups and order use it). The list carries the day as `day` beside the title.
- The lab's address (slug) still contains the day.
