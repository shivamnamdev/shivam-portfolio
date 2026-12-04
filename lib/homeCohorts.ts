// lib/homeCohorts.ts
// Which courses the home page shows, and in which group. Pure, so the rules are unit-tested (tests/unit/home-cohorts.spec.ts).
// The home page only chooses and orders courses from the catalog; it never computes a price or decides who may enroll.
// Recorded courses come first (SCP-138: recorded lessons + live doubt sessions are the main format; live cohorts are tentative).

export type HomeCohortInput = {
  slug: string;
  title: string;
  statusText?: string;
  enrollmentClosed: boolean;
  listed?: boolean;
  format?: "live" | "recorded";
};

export type NextCohort = { slug: string; title: string; statusText: string };

export type HomeCohorts<T> = {
  recorded: T[]; // open recorded courses: "Start today"
  live: T[]; // open live cohorts (a missing format counts as live, as on the course pages)
  upcomingRecorded: T[]; // listed recorded courses that are not open yet
  upcomingLive: T[]; // listed live cohorts that are not open yet: shown as tentative, no dates promised
  next: NextCohort | null; // the hero badge: the first open recorded course, else the first open live cohort
};

const isRecorded = (c: HomeCohortInput) => c.format === "recorded";

// A course is shown when it is listed (missing means listed, as on /courses) and not hidden (the QA checkout fixture). Catalog order is kept.
export function pickHomeCohorts<T extends HomeCohortInput>(courses: readonly T[], isHidden: (slug: string) => boolean = () => false): HomeCohorts<T> {
  const visible = courses.filter((c) => c.listed !== false && !isHidden(c.slug));
  const open = visible.filter((c) => !c.enrollmentClosed);
  const closed = visible.filter((c) => c.enrollmentClosed);
  const recorded = open.filter(isRecorded);
  const live = open.filter((c) => !isRecorded(c));
  const first = recorded[0] ?? live[0];
  const next = first ? { slug: first.slug, title: first.title, statusText: (first.statusText ?? "").trim() } : null;
  return { recorded, live, upcomingRecorded: closed.filter(isRecorded), upcomingLive: closed.filter((c) => !isRecorded(c)), next };
}
