// lib/homeCohorts.ts
// Which cohorts the home page shows. Pure, so the rules are unit-tested (tests/unit/home-cohorts.spec.ts).
// The home page only chooses and orders cohorts from the catalog; it never computes a price or decides who may enroll.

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
  open: T[]; // open for enrollment: live cohorts first, then recorded courses, catalog order kept inside each group
  upcoming: T[]; // listed but closed: named in the "next batch opens soon" state
  next: NextCohort | null; // the hero badge and the phone bar: the first open live cohort, else the first open course
};

// A course is shown when it is listed (missing means listed, as on /courses) and not hidden (the QA checkout fixture).
export function pickHomeCohorts<T extends HomeCohortInput>(courses: readonly T[], isHidden: (slug: string) => boolean = () => false): HomeCohorts<T> {
  const visible = courses.filter((c) => c.listed !== false && !isHidden(c.slug));
  const openCourses = visible.filter((c) => !c.enrollmentClosed);
  const open = [...openCourses.filter((c) => c.format !== "recorded"), ...openCourses.filter((c) => c.format === "recorded")];
  const upcoming = visible.filter((c) => c.enrollmentClosed);
  const first = open[0];
  const next = first ? { slug: first.slug, title: first.title, statusText: (first.statusText ?? "").trim() } : null;
  return { open, upcoming, next };
}
