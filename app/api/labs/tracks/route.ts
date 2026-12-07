// GET /api/labs/tracks -> { success, data: CatalogTrack[] }
// The Labs list: published python tracks with their published challenges. Anyone may read it; a signed-in learner also gets their best scores.
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { fail } from "@/lib/learnerApi";
import { loadCatalog, loadProgress } from "@/lib/labs/learnerStore";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { userId } = await auth();
    const data = await loadCatalog(userId ? await loadProgress(userId) : undefined);
    return NextResponse.json({ success: true, data, signedIn: !!userId });
  } catch (error) {
    console.error("labs list failed:", error);
    return fail(500, "The labs could not be loaded");
  }
}
