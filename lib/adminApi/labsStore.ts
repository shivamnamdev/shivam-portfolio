// lib/adminApi/labsStore.ts
// Database side of the labs admin API: tracks (kind 'lab_track') and challenges (kind 'lab_challenge') in content_docs. Pure rules: lib/labs/*, labs.ts.
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { runPythonChecks } from "@/lib/labs/runPython";
import { assertChallenge } from "@/lib/labs/schema";
import { scoreResults } from "@/lib/labs/evaluate";
import type { ChallengeBody, CommandSolution, PythonCheck, PythonSolution } from "@/lib/labs/types";
import { gradeCommandLab } from "@/lib/labs/gradeCommands";
import { authorize } from "./guard";
import { ApiError, ok, unprocessable } from "./envelope";
import { ifMatchVersion, limitWrites } from "./request";
import { getRow, shape, updateRow } from "./docStore";
import { writeAudit } from "./audit";
import { slugParam } from "./engagementStore";
import { COURSE_ACTIONS } from "./courses";
import { challengeView, discardDoc, openConflict, publishCheckOf, publishDoc, type ChallengeDoc } from "./labs";

type Row = Awaited<ReturnType<typeof getRow>>;

export const challengeParam = (s: string) => slugParam(s, "challenge");
export const trackParam = (s: string) => slugParam(s, "track");

export const challengeShape = (r: Row) => {
  const { slug, status, version, createdAt, updatedAt, updatedBy } = shape(r) as Record<string, unknown>;
  return { slug, status, version, ...challengeView(r.doc as unknown as ChallengeDoc), createdAt, updatedAt, updatedBy };
};
// What the audit log keeps: who and what, not the whole text of a challenge.
export const challengeNote = (r: Row) => {
  const d = r.doc as unknown as ChallengeDoc;
  return { status: r.status, version: r.version, title: d.title, published: !!d.published, ...(d.publishCheck ? { checks: `${d.publishCheck.passed}/${d.publishCheck.total}${d.publishCheck.error ? " not run" : ""}` } : {}) };
};

// Every challenge of a track (slug and published copy), for the one-open rule and the track delete rule.
export async function challengesOfTrack(trackSlug: string): Promise<{ slug: string; status: string; published: ChallengeBody | null }[]> {
  const { data, error } = await supabaseAdmin.from("content_docs").select("key, status, doc").eq("kind", "lab_challenge").eq("doc->>trackSlug", trackSlug).limit(1000);
  if (error) throw error;
  return (data ?? []).map((r) => ({ slug: r.key as string, status: r.status as string, published: (r.doc as ChallengeDoc).published }));
}

export type VerifyResult = { results: { id: string; name: string; visibility: string; pass: boolean; actual?: string }[]; passed: number; total: number; allPassed: boolean };

// Runs the author's own solution against every check of the DRAFT: Python in the sandbox, git and linux by replaying the solution's commands
// in their simulator (slices L4 and L5).
export async function verifyDoc(doc: ChallengeDoc): Promise<VerifyResult> {
  if (doc.kind === "git" || doc.kind === "linux") {
    const graded = gradeCommandLab(doc.kind, doc.draft.starter, doc.draft.checks, (doc.draft.solution as CommandSolution).commands);
    const results = doc.draft.checks.map((c, i) => ({ id: c.id, name: c.name, visibility: c.visibility, pass: graded[i].pass, ...(graded[i].actual ? { actual: graded[i].actual } : {}) }));
    const s = scoreResults(results, doc.draft.points);
    return { results, passed: s.passed, total: s.total, allPassed: s.allPassed };
  }
  if (doc.kind !== "python") throw unprocessable(`Verifying ${doc.kind} challenges needs the ${doc.kind} simulator, which is not built yet`);
  const run = await runPythonChecks((doc.draft.solution as PythonSolution).code, doc.draft.checks as PythonCheck[]);
  if (run.status === "timeout") throw unprocessable("The solution took too long to run (the limit is 20 seconds)");
  if (run.status === "error") throw unprocessable("The solution could not be run. Check that it is valid Python");
  const results = doc.draft.checks.map((c) => {
    const r = run.results.find((x) => x.id === c.id);
    return { id: c.id, name: c.name, visibility: c.visibility, pass: r?.pass ?? false, ...(r?.actual !== undefined ? { actual: r.actual } : {}) };
  });
  const s = scoreResults(results, doc.draft.points);
  return { results, passed: s.passed, total: s.total, allPassed: s.allPassed };
}

async function writeActor(req: NextRequest) {
  const actor = await authorize(req, "labs:write");
  await limitWrites(actor);
  return actor;
}

// publish, discard, archive, restore. Publish runs the solution against every test and publishes whatever the result (owner decision,
// docs/architecture/labs-publish-with-failing-tests.md); the result is kept as publishCheck for the portal. A solution that cannot be run
// (timeout, invalid Python) is published too, with the reason. Archived, archived track, a second open challenge and an invalid body still refuse.
export async function challengeAction(req: NextRequest, rawSlug: string, action: "publish" | "discard" | "archive" | "restore" | "verify") {
  const actor = action === "verify" ? await (async () => { const a = await authorize(req, "labs:write"); await limitWrites(a); return a; })() : await writeActor(req);
  const slug = challengeParam(rawSlug);
  const row = await getRow("lab_challenge", slug);
  const doc = row.doc as unknown as ChallengeDoc;

  if (action === "verify") return ok(await verifyDoc(doc));

  if (action === "archive" || action === "restore") {
    const rule = COURSE_ACTIONS[action];
    if (!rule.from.includes(row.status as never)) throw unprocessable(`A ${row.status} challenge cannot be ${action === "archive" ? "archived" : "restored"}`);
    const saved = await updateRow("lab_challenge", slug, row.version, { status: rule.to }, actor.id);
    await writeAudit({ actor, action, resource: "lab_challenge", resourceId: slug, before: challengeNote(row), after: challengeNote(saved) });
    return ok(challengeShape(saved));
  }

  if (action === "discard") {
    const next = discardDoc(doc);
    const saved = await updateRow("lab_challenge", slug, ifMatchVersion(req), { doc: next as unknown as Record<string, unknown> }, actor.id);
    await writeAudit({ actor, action, resource: "lab_challenge", resourceId: slug, before: challengeNote(row), after: challengeNote(saved) });
    return ok(challengeShape(saved));
  }

  // publish
  if (row.status === "archived") throw unprocessable("An archived challenge cannot be published. Restore it first");
  assertChallenge(doc.kind, doc.draft);
  const track = await getRow("lab_track", doc.trackSlug);
  if (track.status === "archived") throw unprocessable("The track is archived. Restore the track first");
  const clash = openConflict(await challengesOfTrack(doc.trackSlug), slug, doc.draft);
  if (clash) throw unprocessable(clash);
  const now = new Date();
  const check = await verifyDoc(doc).then(
    (v) => publishCheckOf(now, v),
    (e) => { if (e instanceof ApiError && e.status === 422) return publishCheckOf(now, { error: e.message, total: doc.draft.checks.length }); throw e; },
  );
  const saved = await updateRow("lab_challenge", slug, row.version, { doc: publishDoc(doc, now, check) as unknown as Record<string, unknown>, status: "published" }, actor.id);
  await writeAudit({ actor, action, resource: "lab_challenge", resourceId: slug, before: challengeNote(row), after: challengeNote(saved) });
  return ok(challengeShape(saved));
}
