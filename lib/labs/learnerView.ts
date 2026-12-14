// lib/labs/learnerView.ts
// What a learner may receive about a challenge. The ONLY place a challenge is turned into something that leaves the server for a learner, so the
// rule "hidden tests, hints and the solution never travel before they are earned" lives in one tested function (same lesson as SCP-45 and SCP-53).
import { splitDayTitle } from "./dayTitle";
import type { Check, ChallengeBody, CommandSolution, LabKind, PythonSolution, Starter } from "./types";

export type LearnerTest = { id: string; name: string; visibility: "sample" | "hidden" };
export type LearnerChallenge = {
  slug: string; trackSlug: string; kind: LabKind; title: string; difficulty: string; tags: string[]; points: number;
  statementMd: string; constraintsMd?: string; starter: Starter;
  tests: LearnerTest[];                // every test by name, so the results list can show them
  samples: Check[];                    // the sample checks in full (input and expected), for Run
  hintCount: number;                   // the text of a hint is served one at a time, on request
  hasSolution: true;                   // the solution is served only once this learner has opened it
};

export function learnerChallenge(slug: string, trackSlug: string, kind: LabKind, body: ChallengeBody): LearnerChallenge {
  return {
    slug, trackSlug, kind, title: splitDayTitle(body.title).title, difficulty: body.difficulty, tags: body.tags, points: body.points,
    statementMd: body.statementMd, ...(body.constraintsMd ? { constraintsMd: body.constraintsMd } : {}), starter: body.starter,
    tests: body.checks.map((c) => ({ id: c.id, name: c.name, visibility: c.visibility })),
    samples: body.checks.filter((c) => c.visibility === "sample"),
    hintCount: body.hints.length, hasSolution: true,
  };
}

// A learner's result row: hidden tests show pass or fail and the name only; sample tests may show what was expected and what came out.
export function learnerResult(check: Check, r: { pass: boolean; actual?: string }) {
  if (check.visibility === "hidden") return { id: check.id, name: check.name, visibility: "hidden" as const, pass: r.pass };
  // a code rule has no output to compare: its message says what is missing
  if (check.kind === "code") return { id: check.id, name: check.name, visibility: "sample" as const, pass: r.pass, ...(r.actual ? { note: r.actual } : {}) };
  const expected = check.kind === "stdout" || check.kind === "call" || check.kind === "file" ? check.expected : undefined;
  return { id: check.id, name: check.name, visibility: "sample" as const, pass: r.pass, ...(expected !== undefined ? { expected } : {}), ...(r.actual !== undefined ? { actual: r.actual } : {}) };
}

// The solution as it leaves the server, once a learner has opened it: code for python, the commands for git and linux.
export function solutionAnswer(kind: LabKind, body: ChallengeBody): { code?: string; commands?: string[]; explanationMd?: string } {
  const sol = body.solution as PythonSolution & CommandSolution;
  const answer = kind === "python" ? { code: sol.code } : { commands: sol.commands };
  return { ...answer, ...(sol.explanationMd ? { explanationMd: sol.explanationMd } : {}) };
}
