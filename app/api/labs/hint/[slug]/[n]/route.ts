// GET /api/labs/hint/{slug}/{n} -> { success, data: { n, text, of } }
// Hints are served one at a time, so the page never holds a hint the learner has not asked for. Open to anyone, like the challenge.
import { NextResponse } from "next/server";
import { fail, isSlug } from "@/lib/learnerApi";
import { hintAt } from "@/lib/labs/learner";
import { loadLiveChallenge } from "@/lib/labs/learnerStore";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; n: string }> }) {
  const { slug, n } = await params;
  if (!isSlug(slug) || !/^\d{1,2}$/.test(n)) return fail(404, "Hint not found");
  try {
    const live = await loadLiveChallenge(slug);
    if (!live) return fail(404, "Hint not found");
    const text = hintAt(live.body, Number(n));
    if (text === null) return fail(404, "Hint not found");
    return NextResponse.json({ success: true, data: { n: Number(n), text, of: live.body.hints.length } });
  } catch (error) {
    console.error("lab hint failed:", error);
    return fail(500, "The hint could not be loaded");
  }
}
