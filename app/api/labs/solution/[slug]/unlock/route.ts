// POST /api/labs/solution/{slug}/unlock -> { success, data: { cost, already, solution: { code | commands, explanationMd? } } }
// Opens the solution for this learner (docs/architecture/labs-open-and-solution-points.md): only after their own saved submission;
// one of the track's 2 free solutions, else SOLUTION_PRICE points. The database function spends atomically and never charges twice.
// 403 { access } when not allowed (submit first, not enough points); 503 while SQL step 12 has not run.
import { NextResponse } from "next/server";
import { fail, isSlug, requireLearner } from "@/lib/learnerApi";
import { hasSubmitted, loadLiveChallenge, loadSolutionAccess, unlockSolution } from "@/lib/labs/learnerStore";
import { accessMessage } from "@/lib/labs/solutionPoints";
import { solutionAnswer } from "@/lib/labs/learnerView";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const who = await requireLearner();
  if ("response" in who) return who.response;
  const { slug } = await params;
  if (!isSlug(slug)) return fail(404, "Challenge not found");
  try {
    const live = await loadLiveChallenge(slug);
    if (!live) return fail(404, "Challenge not found");
    if (!(await hasSubmitted(who.userId, slug))) {
      return NextResponse.json({ success: false, error: accessMessage({ state: "submit-first" }), access: { state: "submit-first" } }, { status: 403 });
    }
    const out = await unlockSolution(who.userId, slug, live.trackSlug);
    if (!out.ok) {
      if ("error" in out) return fail(503, accessMessage({ state: "unavailable" }));
      const access = await loadSolutionAccess(who.userId, slug, live.trackSlug);
      return NextResponse.json({ success: false, error: accessMessage(access), access }, { status: 403 });
    }
    return NextResponse.json({ success: true, data: { cost: out.cost, already: out.already, solution: solutionAnswer(live.kind, live.body) } });
  } catch (error) {
    console.error("lab solution unlock failed:", error);
    return fail(500, "The solution could not be opened");
  }
}
