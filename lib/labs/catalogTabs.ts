// lib/labs/catalogTabs.ts
// The /labs technology tabs (docs/architecture/labs-catalog-tabs.md): which tabs exist, which are greyed, which opens first,
// the numbers on a tab's header card, and the search. Pure: no database, no network; tested in tests/unit/labs-catalog-tabs.spec.ts.
import type { Difficulty, LabKind } from "./types";
import { DIFFICULTIES } from "./types";
import type { CatalogTrack } from "./learner";
import { DAY_TOPICS } from "./dayTopics";
import { dayOf } from "./dayTitle";

export type LabTabId = "python" | "git" | "linux" | "docker" | "kubernetes" | "sql";
export type LabTabDef = { id: LabTabId; label: string; kinds: readonly LabKind[]; blurb: string };
export type LabTab = LabTabDef & { enabled: boolean; trackCount: number; challengeCount: number };

// The fixed tab list, in this order. Docker, Kubernetes and SQL have no lab kind yet, so they stay greyed ("Coming soon").
export const LAB_TABS: readonly LabTabDef[] = [
  { id: "python", label: "Python", kinds: ["python"], blurb: "Write small Python programs and check them against the tests." },
  { id: "git", label: "Git", kinds: ["git"], blurb: "Practise git commands in a safe repository that runs in your browser." },
  { id: "linux", label: "Linux", kinds: ["linux"], blurb: "Practise shell commands on files and folders that run in your browser." },
  { id: "docker", label: "Docker", kinds: [], blurb: "Build and run containers." },
  { id: "kubernetes", label: "Kubernetes", kinds: [], blurb: "Deploy and manage workloads on a cluster." },
  { id: "sql", label: "SQL", kinds: [], blurb: "Query and shape data with SQL." },
];

export const tracksOfTab = (tracks: CatalogTrack[], tab: Pick<LabTabDef, "kinds">): CatalogTrack[] => tracks.filter((t) => tab.kinds.includes(t.kind));

// Every tab with its counts; a tab is enabled when it holds at least one live challenge.
export function labTabs(tracks: CatalogTrack[]): LabTab[] {
  return LAB_TABS.map((def) => {
    const mine = tracksOfTab(tracks, def).filter((t) => t.challenges.length > 0);
    const challengeCount = mine.reduce((n, t) => n + t.challenges.length, 0);
    return { ...def, enabled: challengeCount > 0, trackCount: mine.length, challengeCount };
  });
}

const isTabId = (v: string | null): v is LabTabId => LAB_TABS.some((t) => t.id === v);

// The tab to show first: ?tab= when it names an enabled tab, else the tab holding the #track of the address ("Practice this course"),
// else the first enabled tab; null when every tab is greyed.
export function initialTab(tabs: LabTab[], query: string | null, hashTrack: string | null, tracks: CatalogTrack[]): LabTabId | null {
  const enabled = (id: LabTabId) => tabs.some((t) => t.id === id && t.enabled);
  if (isTabId(query) && enabled(query)) return query;
  const track = hashTrack ? tracks.find((t) => t.slug === hashTrack) : undefined;
  if (track) { const tab = tabs.find((t) => t.enabled && t.kinds.includes(track.kind)); if (tab) return tab.id; }
  return tabs.find((t) => t.enabled)?.id ?? null;
}

export type TabStats = {
  total: number; maxPoints: number; solved?: number; points?: number;
  byDifficulty: Record<Difficulty, { total: number; solved?: number }>;
};

// The header card and progress ring of one tab. Every lab is open to everyone (docs/architecture/labs-open-and-solution-points.md);
// `solved` and `points` (the learner's best scores) only for a signed-in learner. maxPoints: what the tab's questions are worth.
export function tabStats(tracks: CatalogTrack[], tab: Pick<LabTabDef, "kinds">, signedIn: boolean): TabStats {
  const all = tracksOfTab(tracks, tab).flatMap((t) => t.challenges);
  const byDifficulty = Object.fromEntries(DIFFICULTIES.map((d) => {
    const of = all.filter((c) => c.difficulty === d);
    return [d, signedIn ? { total: of.length, solved: of.filter((c) => c.solved).length } : { total: of.length }];
  })) as TabStats["byDifficulty"];
  return {
    total: all.length, maxPoints: all.reduce((s, c) => s + c.points, 0), byDifficulty,
    ...(signedIn ? { solved: all.filter((c) => c.solved).length, points: all.reduce((s, c) => s + (c.best ?? 0), 0) } : {}),
  };
}

// The search: the tab's tracks with only the challenges whose title or a tag holds the text (case and outer spaces ignored).
// Tracks left with no challenge are dropped; an empty search keeps everything.
export function filterTracks(tracks: CatalogTrack[], tab: Pick<LabTabDef, "kinds">, text: string): CatalogTrack[] {
  const q = text.trim().toLowerCase();
  const mine = tracksOfTab(tracks, tab);
  if (!q) return mine;
  return mine
    .map((t) => ({ ...t, challenges: t.challenges.filter((c) => c.title.toLowerCase().includes(q) || c.tags.some((g) => g.toLowerCase().includes(q))) }))
    .filter((t) => t.challenges.length > 0);
}

// "3 / 12 solved" under a track's heading (signed-in learners).
export const trackSolved = (t: CatalogTrack) => ({ solved: t.challenges.filter((c) => c.solved).length, total: t.challenges.length });

// A row's status: solved, tried (a saved best below full points), or not started.
export type RowStatus = "solved" | "tried" | "new";
export const rowStatus = (c: { solved?: boolean; best?: number }): RowStatus => (c.solved ? "solved" : c.best !== undefined ? "tried" : "new");

// One table per question level inside a track (docs/architecture/labs-level-tables.md): the level is the difficulty.
// Easy, then Medium, then Hard; a level with no question gets no table; inside a level the track's own order is kept.
export const LEVEL_LABEL: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
export type LevelTable = { level: Difficulty; label: string; challenges: CatalogTrack["challenges"] };
export function levelTables(track: Pick<CatalogTrack, "challenges">): LevelTable[] {
  return DIFFICULTIES
    .map((level) => ({ level, label: LEVEL_LABEL[level], challenges: track.challenges.filter((c) => c.difficulty === level) }))
    .filter((t) => t.challenges.length > 0);
}

// A track whose titles start with "Day NN" gets one table per day instead (labs-level-tables.md section 6): days in number order,
// questions without a day last, the track's own order inside a table. Any other track keeps the level tables.
export type TrackTable = { key: string; label: string; level?: Difficulty; challenges: CatalogTrack["challenges"] };
// The catalog sends the day beside a title that no longer carries it; a title that still does is read as before.
const dayIn = (c: { title: string; day?: number }): number | null => c.day ?? dayOf(c.title);
export function trackTables(track: Pick<CatalogTrack, "challenges"> & { slug?: string }): TrackTable[] {
  if (!track.challenges.some((c) => dayIn(c) !== null)) return levelTables(track).map((t) => ({ key: `level-${t.level}`, label: t.label, level: t.level, challenges: t.challenges }));
  const days = [...new Set(track.challenges.map((c) => dayIn(c)))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  const topics = DAY_TOPICS[track.slug ?? ""] ?? {};
  return days.map((d) => ({
    key: d === null ? "day-other" : `day-${d}`, label: d === null ? "More questions" : topics[d] ?? `Day ${String(d).padStart(2, "0")}`,
    challenges: track.challenges.filter((c) => dayIn(c) === d),
  }));
}

// Day tables start closed except this one: the first with a question not yet solved (a guest: the first); none when all are solved.
export const firstOpenKey = (tables: TrackTable[]): string | null => tables.find((t) => t.challenges.some((c) => !c.solved))?.key ?? null;
