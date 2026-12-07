// lib/labs/report.ts
// Open Labs slice L6: the admin Labs report (docs/architecture/open-labs.md section 18). Counts only: no learner id, name or e-mail leaves here.
// Pure: lib/labs/reportStore.ts reads the rows. A learner "solved" a challenge when one of their attempts passed every test.

export type AttemptRow = { user_id: string; challenge_slug: string; passed: number; total: number; hints_used: number };
export type ChallengeInfo = { slug: string; title: string; trackSlug: string; status: string };
export type LabsReportRow = { challenge: string; title: string; track: string; status: string; attempts: number; learners: number; solved: number; passRate: number; avgHints: number };

export function labsReport(attempts: AttemptRow[], challenges: ChallengeInfo[]): LabsReportRow[] {
  const by = new Map<string, { attempts: number; learners: Set<string>; solved: Set<string>; hints: number }>();
  for (const a of attempts) {
    const s = by.get(a.challenge_slug) ?? { attempts: 0, learners: new Set<string>(), solved: new Set<string>(), hints: 0 };
    s.attempts++; s.learners.add(a.user_id); s.hints += Math.max(0, a.hints_used || 0);
    if (a.total > 0 && a.passed >= a.total) s.solved.add(a.user_id);
    by.set(a.challenge_slug, s);
  }
  const info = new Map(challenges.map((c) => [c.slug, c]));
  const slugs = new Set([...challenges.map((c) => c.slug), ...by.keys()]);
  return [...slugs].map((slug) => {
    const s = by.get(slug);
    const c = info.get(slug);
    const learners = s?.learners.size ?? 0, solved = s?.solved.size ?? 0;
    return {
      challenge: slug, title: c?.title ?? "(deleted challenge)", track: c?.trackSlug ?? "", status: c?.status ?? "deleted",
      attempts: s?.attempts ?? 0, learners, solved, passRate: learners ? Math.round((100 * solved) / learners) : 0,
      avgHints: s && s.attempts ? Math.round((10 * s.hints) / s.attempts) / 10 : 0,
    };
  }).sort((a, b) => b.attempts - a.attempts || a.track.localeCompare(b.track) || a.challenge.localeCompare(b.challenge));
}
