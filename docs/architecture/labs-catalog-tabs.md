# Labs catalog: technology tabs and a practice-list layout (Blueprint, APPROVED)

Status: approved by the owner 2026-12-08 with all three recommendations (tabs Python, Git, Linux, Docker, Kubernetes, SQL; one table per track; admin preview unchanged). Built on `feat/SCP-142-labs-catalog-tabs` (open-labs.md section 25). Part of SCP-142 (Open Labs).

Owner note for later: a track may get several tables, one per level of question (section 7).

Owner request (2026-12-08): "before we go ahead publishing more content, I want a UI upgrade on it. It must look like https://neetcode.io/practice. There must be tabs for Python, Git, Linux, Docker, Kubernetes, etc. A tab is greyed out if no lab has been added to that track. Under each track, labs must look like the link I shared."

The layout of the reference is the model, not its branding. The page keeps this site's dark theme, fonts, Navbar and Footer, and uses no name, logo or artwork from neetcode.io.

## 1. What the reference page does (screenshot taken 2026-12-08)

- **A header card:** the list's name in large type, a one-line description, and small stat tiles ("Solved 0/20", "Free 4", "Pro 16").
- **A list picker** sits under the card. It is a pill row: the first choice is shown as a pill, and the others open from a menu.
- **Search:** a box above the list.
- **Topic tables:** the questions are grouped under topic headings ("Implement Data Structures", "Sorting", "Graphs"). Each topic has its own rounded table with three columns: STATUS (an empty circle, ticked when solved), PROBLEM (the title, plus a small lock when it is not open to you) and DIFFICULTY (coloured Easy, Medium or Hard). Rows you cannot open are dimmed.
- **A right column:** a progress ring with solved counts per difficulty, a streak calendar, and a ranking card.
- **A left menu** of site sections.

## 2. Blueprint

- **North Star:** `/labs` reads like a practice list. You pick a technology tab, then work down topic tables with a clear solved/locked state and difficulty on every row.
- **Integrations:**
  - Clerk: signed in or not, as today.
  - Supabase: no change. The page reads the same `GET /api/labs/tracks`, which already returns each track's `kind` and, for a signed-in learner, `best` and `solved` per challenge.
  - No new service, no SQL, no new package (icons come from `lucide-react`, already installed), no new env var.
- **Source of truth:** `content_docs` (published tracks and challenges), exactly as the current page uses it.
- **Delivery:** the `/labs` page.
- **Rules:**
  - Learners see only what they see today: published challenges of published tracks.
  - The tab layout changes no access rule. A guest still opens only the "Free to try" challenge of each track, and any other row opens the sign-in dialog.

## 3. Data shapes (pure functions in `lib/labs/catalogTabs.ts`, unit-tested)

```ts
// The fixed tab list. A tab is enabled when at least one live track has one of its kinds.
export type LabTabId = "python" | "git" | "linux" | "docker" | "kubernetes" | "sql";
export type LabTab = { id: LabTabId; label: string; kinds: LabKind[]; enabled: boolean; trackCount: number; challengeCount: number };
export function labTabs(tracks: CatalogTrack[]): LabTab[];

// The tab to show first: ?tab=..., else the tab holding the #track in the address, else the first enabled tab (none: every tab is greyed).
export function initialTab(tabs: LabTab[], query: string | null, hashTrack: string | null, tracks: CatalogTrack[]): LabTabId | null;

// The header card's numbers for one tab (signed-in learners only get solved).
export type TabStats = { total: number; free: number; signInNeeded: number; solved?: number;
  byDifficulty: Record<Difficulty, { total: number; solved?: number }> };
export function tabStats(tracks: CatalogTrack[], tab: LabTab, signedIn: boolean): TabStats;

// The search: the track sections of one tab with only the challenges whose title or tags contain the text (case ignored); empty sections are left out.
export function filterTracks(tracks: CatalogTrack[], tab: LabTab, text: string): CatalogTrack[];
```

`LabKind` stays `python | git | linux`. Docker, Kubernetes and SQL have no kind yet, so their tabs are always greyed with "Coming soon" until a kind and a workspace are built for them.

## 4. The page, top to bottom

1. **Title and one-line intro** (today's text, shorter).
2. **Technology tabs:** Python, Git, Linux, Docker, Kubernetes, SQL, each with its icon and the challenge count.
   - A tab with no live lab is greyed out and cannot be pressed. It has a "Coming soon" tooltip and `aria-disabled`.
   - The chosen tab is kept in the address (`/labs?tab=git`), so it can be shared.
   - On a phone, the tabs scroll sideways.
3. **Header card for the tab:** the tab's name, a one-line description, and stat tiles: "Solved x/y" (signed in) or "Questions y" (guest), "Free to try n", and "Sign in to open m" (guests only).
4. **Track picker:** a pill per track of that tab (for example "Python Foundation", "Python Practice"), plus "All".
   - Picking one scrolls to its section.
   - Old "Practice this course" links (`/labs#{track}`) still work: they open the right tab and scroll to the track.
5. **Search box** filters the rows of the open tab by title or tag.
6. **One table per track** (the reference's topic tables).
   - The track title is the heading, its description sits underneath, and a "3 / 12 solved" bar shows for signed-in learners.
   - Columns: STATUS, CHALLENGE, DIFFICULTY, and POINTS (hidden on a phone).
   - Status shows a ring when not started, a half-filled ring with best/points when tried, and a green tick when solved.
   - The challenge cell holds the title, a "Free to try" badge, and a lock for guests on locked rows. Locked rows are dimmed and open the sign-in dialog, as today.
7. **Right column** (wide screens; below the list on a phone, so the questions come first): a progress ring for the tab with Easy, Medium and Hard counts (solved/total when signed in, totals for guests), and a "Sign in to save your progress" card for guests.

Left out on purpose:
- **The streak calendar and ranking:** no data exists for them, and they would need new tables.
- **The left menu:** the site's Navbar already does that job.
- **The reference's course cards:** "Practice this course" already links courses to labs.

## 5. Tests (ship with the code)

- **Unit** (`tests/unit/labs-catalog-tabs.spec.ts`):
  - tabs are enabled and greyed by kind;
  - Docker, Kubernetes and SQL are always greyed;
  - the order of `initialTab`'s choices (query, then hash, then first enabled, then null);
  - the counts in `tabStats` for guests and signed-in learners, by difficulty;
  - search by title and by tag, case ignored, with empty sections dropped.
- **UI on QA** (update `tests/ui/labs/*`, chromium and webkit; a phone size too):
  - the tabs and the greyed ones;
  - switching tabs changes the address;
  - `/labs#{track}` opens the right tab;
  - the search;
  - a guest's locked row opens the sign-in dialog;
  - a solved row shows the tick.
- **Screenshots** (desktop and phone, guest and signed in) shown to the owner before the PR.

## 6. Decisions for the owner

1. **Tabs:** Python, Git, Linux, Docker, Kubernetes and SQL (recommended), or another list? Each greyed tab costs nothing, and a tab lights up once its kind exists and has a published lab.
2. **Tables:** one table per track, with the track as the topic heading (recommended, no new data). The alternative is one table per tag inside a track, which needs every challenge's tags tidied first.
3. **Admin Labs preview** (`/preview/labs`): keep it as it is for now (recommended), or move it to the same tab layout in the same change.

## 7. Later (owner, 2026-12-08)

- **Several tables per track:** one per level of question. This needs a level (or section) field on the challenge, filled in the editor and by the import. Until then, it is one table per track.
