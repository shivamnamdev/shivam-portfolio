// GET /api/labs/solution/{slug} -> { success, data: { code | commands, explanationMd? } }  (code for python, commands for git)
// The instructor's solution, only for a signed-in learner who has a saved submission of this challenge (same idea as SCP-54 canViewSolution).
import { NextResponse } from "next/server";
import { fail, isSlug, requireLearner } from "@/lib/learnerApi";
import { hasSubmitted, loadLiveChallenge } from "@/lib/labs/learnerStore";
import type { CommandSolution, PythonSolution } from "@/lib/labs/types";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const who = await requireLearner();
  if ("response" in who) return who.response;
  const { slug } = await params;
  if (!isSlug(slug)) return fail(404, "Challenge not found");
  try {
    const live = await loadLiveChallenge(slug);
    if (!live) return fail(404, "Challenge not found");
    if (!(await hasSubmitted(who.userId, slug))) return fail(403, "Submit your own answer first, then the solution opens");
    const sol = live.body.solution as PythonSolution & CommandSolution;
    const answer = live.kind === "python" ? { code: sol.code } : { commands: sol.commands };
    return NextResponse.json({ success: true, data: { ...answer, ...(sol.explanationMd ? { explanationMd: sol.explanationMd } : {}) } });
  } catch (error) {
    console.error("lab solution failed:", error);
    return fail(500, "The solution could not be loaded");
  }
}
