// GET /api/labs/my-progress -> { success, data: { [challengeSlug]: { best, solved, attempts } } }  (signed-in learners only)
import { NextResponse } from "next/server";
import { fail, requireLearner } from "@/lib/learnerApi";
import { loadProgress } from "@/lib/labs/learnerStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const who = await requireLearner();
  if ("response" in who) return who.response;
  try {
    return NextResponse.json({ success: true, data: await loadProgress(who.userId) });
  } catch (error) {
    console.error("lab progress failed:", error);
    return fail(500, "Your progress could not be loaded");
  }
}
