// POST /api/labs/challenges/{slug}/submit  { code, claim?, hintsUsed?, durationMs? }
//   -> { success, data: { results, passed, total, score, allPassed, saved, canViewSolution } }
// Grades the code against EVERY test (hidden ones included) in the server sandbox; the browser never sends a score.
// Signed-in learners: the attempt is saved (table lab_attempts). Guests: only on the open challenge, graded and never stored (section 3a).
// `claim: true` is the guest's kept submission sent once after sign-in: it is re-graded here like any other Submit and saved.
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { fail, isSlug, readJson } from "@/lib/learnerApi";
import { clientIp, rateLimitAllows } from "@/lib/rateLimit";
import { canOpen, parseSubmit, submitLimits } from "@/lib/labs/learner";
import { learnerResult } from "@/lib/labs/learnerView";
import { runPythonChecks } from "@/lib/labs/runPython";
import { scoreResults } from "@/lib/labs/evaluate";
import { loadLiveChallenge, saveLabAttempt } from "@/lib/labs/learnerStore";
import type { PythonCheck } from "@/lib/labs/types";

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
    if (!canOpen(live.body.open, !!userId)) return fail(401, "Sign in to submit this challenge");
    if (live.kind !== "python") return fail(422, "This kind of lab cannot be submitted yet");

    for (const l of submitLimits(who)) {
      if (!(await rateLimitAllows(l.key, l.windowSeconds, l.limit))) {
        return fail(429, userId ? "Too many submissions. Wait a minute and try again" : "Too many submissions from this network. Sign in, or wait a few minutes. Run still works");
      }
    }
    if (grading.has(lockKey)) return fail(429, "Your last submission is still being graded");
    grading.add(lockKey);
    try {
      const checks = live.body.checks as PythonCheck[];
      const run = await runPythonChecks(parsed.value.code, checks);
      if (run.status === "timeout") return fail(408, "Your program ran for too long (the limit is 20 seconds)");
      if (run.status === "error") return fail(422, "Your program could not be graded. Check that it is valid Python");
      const results = checks.map((c, i) => learnerResult(c, run.results[i]));
      const s = scoreResults(run.results, live.body.points);
      const saved = userId
        ? await saveLabAttempt({ userId, challengeSlug: slug, trackSlug: live.trackSlug, version: live.version, code: parsed.value.code, passed: s.passed, total: s.total, score: s.score, hintsUsed: parsed.value.hintsUsed, durationMs: parsed.value.durationMs })
        : false;
      return NextResponse.json({ success: true, data: { results, passed: s.passed, total: s.total, score: s.score, allPassed: s.allPassed, saved, canViewSolution: saved, claimed: parsed.value.claim && saved } });
    } finally {
      grading.delete(lockKey);
    }
  } catch (error) {
    console.error("lab submit failed:", error);
    return fail(500, "The submission could not be graded");
  }
}
