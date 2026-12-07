// lib/courseGate.ts
// Server only. Used by the layouts of /learning/[slug] and /live/[slug] (SCP-39): enrolment (or admin) is checked here, on the server, before any
// course page code is sent. The rule itself is courseGate in lib/courseAccess.ts (unit-tested).
import "server-only";
import { auth } from "@clerk/nextjs/server";
import { courseGate } from "@/lib/courseAccess";
import { hasCourseAccess, isSlug } from "@/lib/learnerApi";

export async function gateFor(slug: string): Promise<"show" | "denied"> {
  const slugValid = isSlug(slug);
  // SCP-140: the proxy skips paths that end in a file extension (/learning/x.js), so auth() would throw there; an invalid slug needs no session.
  if (!slugValid) return courseGate({ signedIn: false, slugValid, hasAccess: null });
  const { userId } = await auth();
  let hasAccess: boolean | null = null;
  if (userId && slugValid) {
    try { hasAccess = await hasCourseAccess(userId, slug); }
    catch (e) { console.error("course gate: enrolment lookup failed:", (e as Error).message?.slice(0, 100)); }
  }
  return courseGate({ signedIn: !!userId, slugValid, hasAccess });
}
