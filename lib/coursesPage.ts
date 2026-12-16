// lib/coursesPage.ts
// What each tab of /courses holds. Pure, unit-tested in tests/unit/courses-page.spec.ts. Nothing here prices a course or decides who may enroll.

export const COURSES_TABS = [
  { id: "courses", label: "Courses" },
  { id: "paths", label: "Learning paths" },
  { id: "live", label: "Live cohorts" },
] as const;

export type CoursesTab = (typeof COURSES_TABS)[number]["id"];

// The tab named by the address bar (#paths, #live), so a tab can be linked to and survives a reload. Anything else is the first tab.
export function tabFromHash(hash: string): CoursesTab {
  const id = hash.replace(/^#/, "");
  return COURSES_TABS.find((t) => t.id === id)?.id ?? "courses";
}

type TabInput = { enrollmentClosed: boolean; format?: "live" | "recorded" };

// "Courses" lists everything, what can be joined today first; "Live cohorts" lists the live ones (a missing format counts as live, as on the
// home page). Catalog order is kept inside each part. The input is not changed.
export function catalogTabs<T extends TabInput>(courses: readonly T[]): { all: T[]; live: T[] } {
  const all = [...courses.filter((c) => !c.enrollmentClosed), ...courses.filter((c) => c.enrollmentClosed)];
  return { all, live: all.filter((c) => c.format !== "recorded") };
}
