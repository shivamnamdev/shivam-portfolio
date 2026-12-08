# Labs challenge page: a full-screen workspace layout (Blueprint, APPROVED)

Status: approved by the owner 2026-12-08 with all three recommendations (slim lab bar in place of the site Navbar on this page, draggable remembered divider, the extras left out). Built on `feat/SCP-142-labs-challenge-layout` (open-labs.md section 27). Part of SCP-142 (Open Labs).

Owner request (2026-12-08): "I want the problem solving page's UI to be like the attached image" (a screenshot of a neetcode.io problem page). As with [labs-catalog-tabs.md](labs-catalog-tabs.md), the layout is the model, not the branding. The site's theme stays, and no name, logo or artwork from neetcode.io is used.

## 1. The reference, and today's page

**Reference** (owner's screenshot):
- **A slim top bar:** the list's name with a list icon, then ‹ › to move to the previous or next problem; sign-in on the right.
- **Two full-height panels with a divider between them.**
- **The left panel** has tabs (Question, Solution, Submissions, Discuss). The Question tab shows the title, a difficulty pill and the statement, and scrolls on its own.
- **The right panel:**
  - a toolbar with the language and small icon buttons (reset, settings, full screen);
  - a Hint button and the cursor position;
  - the editor, filling the height;
  - a collapsible **Console** bar at the bottom, with **Run** and **Submit** on the right.

**Today** (`components/labs/LabChallenge.tsx`, shared by `/labs/{track}/{slug}` and the admin draft preview):
- the site Navbar and a breadcrumb;
- below them, the title, difficulty, points and "Free to try";
- a two-column grid: the statement, samples, hints, solution and history all in one left card; a fixed-height editor on the right with Run, Submit and Reset under it; a Results card under that;
- on a phone, Problem, Code (or Terminal) and Results tabs.

## 2. Blueprint

- **North Star:** the challenge page works like a coding workspace that fills the screen. The question on the left, the editor on the right, and results in a console that opens under the editor.
- **Integrations:** none new. Same learner API (`/api/labs/challenges`, `/submit`, `/hint`, `/solution`). No SQL, no new package (icons from the installed `lucide-react`), no new env var.
- **Source of truth:** unchanged (the published challenge in `content_docs`).
- **Delivery:** `/labs/{track}/{slug}`, and the admin draft preview, which uses the same component.
- **Rules:** no change to access, grading, hints, the solution gate, guest submissions, the sign-in dialog or the keyboard shortcuts (Ctrl+Enter runs, Ctrl+Shift+Enter submits).

## 3. The new page (wide screens, from about 1024 px)

1. **Slim lab bar** (replaces the site Navbar on this page only):
   - the site logo (to `/`);
   - a list icon with the track's name (to `/labs#{track}`);
   - ‹ and › to the previous and next question of the track (greyed at the ends);
   - "Free to try" when it applies;
   - on the right, Sign in, or the account button.
   - The admin preview keeps its blue "Learner preview of the draft" note under the bar.
2. **Left panel**, scrolling on its own, with tabs:
   - **Question:** the title, a difficulty pill and a points pill; the statement; constraints; sample tests (input and expected output); hints opened one at a time, as today.
   - **Solution:** shown as today, after the first submission. Before that, it says how to unlock it.
   - **Submissions:** the learner's last submissions (time, tests passed, points). Guests are asked to sign in.
3. **A divider** that can be dragged with the mouse, or moved with the arrow keys when focused, to resize the panels.
   - The left panel stays between 25% and 65% of the width; it starts at 40%.
   - The width is remembered in this browser (localStorage).
4. **Right panel:**
   - **Toolbar:** "Python" (or "Git terminal" or "Linux terminal"), a **Hint** button (opens the next hint in the Question tab), and **Reset** as an icon button with a label for screen readers.
   - **Python:** the Monaco editor fills the height.
   - **Git and Linux:** the terminal fills the top, and the commit graph and files (or the file tree) sit below it, as today.
   - **Console bar** at the bottom: a "Console" toggle on the left, and **Run** and **Submit** on the right.
     - Run or Submit opens the console with the result, as the Results card shows it today: the score, the tests, "Next question" and the not-signed-in note.
     - The console can be closed again.

**Phone and small tablet** (below about 1024 px): the page keeps today's three tabs, Question, Code (or Terminal) and Console, under the slim bar. Run and Submit stay in a bar at the bottom of the screen.

Left out on purpose (no data or no feature behind them): Discuss, the AI helper, the timer, editor settings, the language picker (only Python exists), several solution tabs and the full-screen toggle.

## 4. Data shapes (pure, in `lib/labs/workspace.ts`, unit-tested)

```ts
// The divider: the left panel's share of the width, kept between the limits.
export const SPLIT = { min: 25, max: 65, start: 40, step: 5 } as const;
export function clampSplit(percent: number): number;                     // NaN or junk gives SPLIT.start
export function splitFromPointer(x: number, left: number, width: number): number;
export function readSplit(stored: string | null): number;                 // localStorage value to a safe percent
// The ‹ › arrows: the previous and next question of the track, null at the ends.
export function neighbours(track: { challenges: { slug: string }[] }, slug: string): { prev: string | null; next: string | null };
```

## 5. Tests (ship with the code)

- **Unit:**
  - `clampSplit`, `splitFromPointer` and `readSplit` handle the bounds, junk and NaN;
  - `neighbours` at the start, the middle, the end, and for an unknown slug.
- **UI** (chromium and webkit, and a phone):
  - update `labs-learner`, `labs-git`, `labs-linux`, `labs-l6` and `labs-preview` for the new layout;
  - keep the names they rely on where possible: the Problem, Code and Results regions, the "Run (sample tests)" region, `lab-submit-result` and the Terminal tab;
  - new checks: the left-panel tabs; the console opens on Run; ‹ › go to the neighbours; dragging and arrow keys move the divider, and the width is remembered.
- **Prod:** PRD-LAB-002..004 rely on the page's text, so they will be re-run after the deploy.
- **Screenshots** shown to the owner before the PR: Python, Git, guest, phone and the admin preview.

## 6. Decisions for the owner

1. **Top of the page:** the slim lab bar in place of the site Navbar on the challenge page only (recommended, as in the reference, and more room for code), or keep the site Navbar above the workspace?
2. **Divider:** draggable and remembered (recommended), or a fixed 40/60 split?
3. **Left out:** Discuss, the AI helper, the timer, editor settings and the language picker. Agree (recommended), or should any of them be planned next?

## 7. Later (owner, 2026-12-08): solutions unlocked with XP

Not built yet; needs its own Blueprint and approval.
- **Free solutions:** a learner may open the solution of only 2 challenges freely.
- **Earning XP:** signed-in learners earn XP by coming back daily (a streak), as the courses already do. Their daily streak and points come from `POST /api/learning/stats` and `lib/streakDay.ts` in the `user_stats` row. Labs points could count too.
- **Spending XP:** after the 2 free solutions, a learner redeems XP to open another one. The server keeps which solutions each learner has unlocked, so an unlock is spent once and kept.
- **Questions for that Blueprint:**
  - the XP price of a solution;
  - whether Labs scores add to the same points as the courses;
  - whether guests see any solution;
  - how admins see and adjust a learner's XP.
