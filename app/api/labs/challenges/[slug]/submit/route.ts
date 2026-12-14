// POST /api/labs/challenges/{slug}/submit  { code | commands, claim?, hintsUsed?, durationMs? }  (code for python, commands for git)
//   -> { success, data: { results, passed, total, score, allPassed, saved, solutionAccess? } }
// Grades the code against EVERY test (hidden ones included) in the server sandbox; the browser never sends a score.
// Signed-in learners: the attempt is saved (table lab_attempts). Guests: any challenge, graded and never stored
// (docs/architecture/labs-open-and-solution-points.md).
// `claim: true` is the guest's kept submission sent once after sign-in: it is re-graded here like any other Submit and saved.
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { fail, isSlug, readJson } from "@/lib/learnerApi";
import { clientIp, rateLimitAllows } from "@/lib/rateLimit";
import { parseSubmit, submitLimits, submittedText } from "@/lib/labs/learner";
import { gradeCommandLab } from "@/lib/labs/gradeCommands";
import { learnerResult } from "@/lib/labs/learnerView";
import { runPythonChecks } from "@/lib/labs/runPython";
import { starterFiles } from "@/lib/labs/files";
import { scoreChecks } from "@/lib/labs/evaluate";
import { loadLiveChallenge, loadSolutionAccess, saveLabAttempt } from "@/lib/labs/learnerStore";
import type { CheckResult, PythonCheck } from "@/lib/labs/types";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const grading = new Set<string>();   // one grade at a time per learner or address (per server instance)

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isSlug(slug)) return fail(404, "Challenge not found");
  const parsed = parseSubmit(await readJson(req));
  if (!parsed.ok) return fail(400, parsed.message);
  const { userId } = await auth();
  const who = userId ? { userId } : { ip: clientIp(req) };
  const lockKey = "userId" in who ? `u:${who.userId}` : `ip:${who.ip}`;

  try {
    const live = await loadLiveChallenge(slug);
    if (!live) return fail(404, "Challenge not found");
    const answer = parsed.value;
    if (live.kind === "python" && answer.code === undefined) return fail(400, "A Python challenge takes code");
    if (live.kind !== "python" && answer.commands === undefined) return fail(400, `A ${live.kind === "git" ? "Git" : "Linux"} challenge takes the list of commands you ran`);

    for (const l of submitLimits(who)) {
      if (!(await rateLimitAllows(l.key, l.windowSeconds, l.limit))) {
        return fail(429, userId ? "Too many submissions. Wait a minute and try again" : "Too many submissions from this network. Sign in, or wait a few minutes. Run still works");
      }
    }
    if (grading.has(lockKey)) return fail(429, "Your last submission is still being graded");
    grading.add(lockKey);
    try {
      let graded: CheckResult[];
      if (live.kind === "git" || live.kind === "linux") {
        // the learner's commands are replayed on the starting state in the same simulator the browser used; the browser's state is never trusted
        graded = gradeCommandLab(live.kind, live.body.starter, live.body.checks, answer.commands as string[]);
      } else {
        const run = await runPythonChecks(answer.code as string, live.body.checks as PythonCheck[], starterFiles(live.body.starter));
        if (run.status === "timeout") return fail(408, "Your program ran for too long (the limit is 20 seconds)");
        if (run.status === "error") return fail(422, "Your program could not be graded. Check that it is valid Python");
        graded = run.results;
      }
      const checks = live.body.checks;
      const results = checks.map((c, i) => learnerResult(c, graded[i]));   // hidden tests lose their detail here
      const s = scoreChecks(checks, graded, live.body.points);
      const saved = userId
        ? await saveLabAttempt({ userId, challengeSlug: slug, trackSlug: live.trackSlug, version: live.version, code: submittedText(answer), passed: s.passed, total: s.total, score: s.score, hintsUsed: answer.hintsUsed, durationMs: answer.durationMs })
        : false;
      const solutionAccess = userId ? await loadSolutionAccess(userId, slug, live.trackSlug).catch(() => null) : null;
      return NextResponse.json({ success: true, data: { results, passed: s.passed, total: s.total, score: s.score, allPassed: s.allPassed, saved, claimed: parsed.value.claim && saved, ...(solutionAccess ? { solutionAccess } : {}) } });
    } finally {
      grading.delete(lockKey);
    }
  } catch (error) {
    console.error("lab submit failed:", error);
    return fail(500, "The submission could not be graded");
  }
}
