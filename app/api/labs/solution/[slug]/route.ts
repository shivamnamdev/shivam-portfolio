// GET /api/labs/solution/{slug} -> { success, data: { code | commands, explanationMd? } }  (code for python, commands for git and linux)
// The instructor's solution, only once this learner has opened it (POST .../unlock: after their own saved submission, 2 free per track,
// then bought with points; docs/architecture/labs-open-and-solution-points.md). Otherwise 403 with { access } saying why and what it costs.
import { NextResponse } from "next/server";
import { fail, isSlug, requireLearner } from "@/lib/learnerApi";
import { loadLiveChallenge, loadSolutionAccess } from "@/lib/labs/learnerStore";
import { accessMessage } from "@/lib/labs/solutionPoints";
import { solutionAnswer } from "@/lib/labs/learnerView";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const who = await requireLearner();
  if ("response" in who) return who.response;
  const { slug } = await params;
  if (!isSlug(slug)) return fail(404, "Challenge not found");
  try {
    const live = await loadLiveChallenge(slug);
    if (!live) return fail(404, "Challenge not found");
    const access = await loadSolutionAccess(who.userId, slug, live.trackSlug);
    if (access.state !== "unlocked") return NextResponse.json({ success: false, error: accessMessage(access), access }, { status: 403 });
    return NextResponse.json({ success: true, data: solutionAnswer(live.kind, live.body) });
  } catch (error) {
    console.error("lab solution failed:", error);
    return fail(500, "The solution could not be loaded");
  }
}
