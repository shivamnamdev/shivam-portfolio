// lib/xp.ts
// Course XP (user_stats.total_points): recomputed from a learner's progress rows by /api/xp/sync, and read by the Labs solution
// balance (docs/architecture/labs-open-and-solution-points.md). Pure: tested in tests/unit/labs-solution-points.spec.ts.
export const XP_PER_VIDEO = 10;
export const XP_PER_ASSIGNMENT = 50;

export const courseXp = (videos: number, assignments: number): number =>
  Math.max(0, Math.floor(videos)) * XP_PER_VIDEO + Math.max(0, Math.floor(assignments)) * XP_PER_ASSIGNMENT;
