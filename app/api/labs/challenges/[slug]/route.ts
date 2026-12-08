// GET /api/labs/challenges/{slug} -> { success, data: LearnerChallenge & { history } }
// Statement, starter and the sample tests only (lib/labs/learnerView.ts): hidden tests, hint text and the solution never leave here.
// The open challenge of a track is for anyone; every other one needs sign-in (docs/architecture/open-labs.md section 3a).
// ?draft=1 (the admin's learner preview, docs/architecture/labs-import-and-preview.md section 4): the DRAFT of any challenge, shaped the same
// way (hidden tests, hints and the solution still left out), plus whether learners see it. Admin only: 403 for anyone else, never a fallback.
import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { isAdminEmail } from "@/lib/admin";
import { getPrimaryEmail } from "@/lib/serverAuth";
import { fail, isSlug } from "@/lib/learnerApi";
import { learnerChallenge } from "@/lib/labs/learnerView";
import { canOpen } from "@/lib/labs/learner";
import { loadLiveChallenge, loadPreviewChallenge, myAttempts } from "@/lib/labs/learnerStore";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isSlug(slug)) return fail(404, "Challenge not found");
  try {
    if (new URL(req.url).searchParams.get("draft") === "1") {
      if (!isAdminEmail(getPrimaryEmail(await currentUser()))) return fail(403, "The draft preview is for the admin only");
      const draft = await loadPreviewChallenge(slug);
      if (!draft) return fail(404, "Challenge not found");
      return NextResponse.json({ success: true, data: { ...learnerChallenge(slug, draft.trackSlug, draft.kind, draft.body), history: [], preview: { status: draft.status, live: draft.live, note: draft.note } }, signedIn: true });
    }
    const live = await loadLiveChallenge(slug);
    if (!live) return fail(404, "Challenge not found");
    const { userId } = await auth();
    if (!canOpen(live.body.open, !!userId)) return NextResponse.json({ success: false, error: "Sign in to open this challenge", locked: true, title: live.body.title }, { status: 401 });
    const history = userId ? await myAttempts(userId, slug) : [];
    return NextResponse.json({ success: true, data: { ...learnerChallenge(slug, live.trackSlug, live.kind, live.body), history }, signedIn: !!userId });
  } catch (error) {
    console.error("lab challenge read failed:", error);
    return fail(500, "The challenge could not be loaded");
  }
}
