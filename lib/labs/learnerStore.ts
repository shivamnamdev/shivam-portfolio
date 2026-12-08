// lib/labs/learnerStore.ts
// Server only. Database reads and writes for the learner Labs routes (app/api/labs/*). The rules are in ./learner.ts.
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { LEARNER_KINDS, attemptRow, catalogView, isMissingTable, liveChallenge, progressFrom, type CatalogTrack, type ChallengeRow, type Progress, type TrackRow } from "./learner";
import { challengePreviewNote, previewCatalog, type PreviewChallengeRow, type PreviewTrack } from "./preview";
import { FREE_SOLUTIONS_PER_TRACK, SOLUTION_PRICE, pointsBalance, pointsEarned, solutionAccess, unlockOutcome, type SolutionAccess, type UnlockOutcome } from "./solutionPoints";
import { courseXp } from "@/lib/xp";


export async function loadCatalog(progress?: Progress): Promise<CatalogTrack[]> {
  const [t, c] = await Promise.all([
    supabaseAdmin.from("content_docs").select("key, status, doc").eq("kind", "lab_track").eq("status", "published").limit(200),
    supabaseAdmin.from("content_docs").select("key, status, version, doc").eq("kind", "lab_challenge").eq("status", "published").limit(2000),
  ]);
  if (t.error) throw t.error;
  if (c.error) throw c.error;
  const tracks = (t.data ?? []).map((r) => ({ slug: r.key, status: r.status, doc: r.doc })) as TrackRow[];
  const challenges = (c.data ?? []).map((r) => ({ slug: r.key, status: r.status, version: r.version, doc: r.doc })) as ChallengeRow[];
  return catalogView(tracks, challenges, progress);
}

export async function loadLiveChallenge(slug: string) {
  const { data: row, error } = await supabaseAdmin.from("content_docs").select("key, status, version, doc").eq("kind", "lab_challenge").eq("key", slug).maybeSingle();
  if (error) throw error;
  if (!row) return null;
  const trackSlug = (row.doc as { trackSlug?: unknown })?.trackSlug;
  if (typeof trackSlug !== "string") return null;
  const { data: track, error: trackError } = await supabaseAdmin.from("content_docs").select("key, status, doc").eq("kind", "lab_track").eq("key", trackSlug).maybeSingle();
  if (trackError) throw trackError;
  return liveChallenge(
    track ? ({ slug: track.key, status: track.status, doc: track.doc } as TrackRow) : null,
    { slug: row.key, status: row.status, version: row.version, doc: row.doc } as ChallengeRow,
  );
}

// Saves one attempt. Returns false (and logs) when the table is missing or the write fails: grading never fails because of the save.
export async function saveLabAttempt(a: Parameters<typeof attemptRow>[0]): Promise<boolean> {
  const { error } = await supabaseAdmin.from("lab_attempts").insert([attemptRow(a)]);
  if (error) { console.error("lab attempt not saved:", isMissingTable(error) ? "table lab_attempts missing (run SQL step 11b)" : error.message); return false; }
  return true;
}

// A learner's progress over every challenge. An empty map when the table is missing (SQL 11b not run yet).
export async function loadProgress(userId: string): Promise<Progress> {
  const { data, error } = await supabaseAdmin.from("lab_attempts").select("challenge_slug, score, passed, total").eq("user_id", userId).limit(5000);
  if (error) { if (isMissingTable(error)) return {}; throw error; }
  return progressFrom(data ?? []);
}

export async function hasSubmitted(userId: string, challengeSlug: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("lab_attempts").select("id").eq("user_id", userId).eq("challenge_slug", challengeSlug).limit(1);
  if (error) { if (isMissingTable(error)) return false; throw error; }
  return (data ?? []).length > 0;
}

// ---- solutions: 2 free per track, then bought with points (docs/architecture/labs-open-and-solution-points.md) ----
// Course XP is counted from the progress rows the same way /api/xp/sync does, so it is current even before the dashboard sync ran.
async function courseXpOf(userId: string): Promise<number> {
  const [videos, assignments] = await Promise.all([
    supabaseAdmin.from("video_progress").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabaseAdmin.from("assignment_progress").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  if (videos.error) throw videos.error;
  if (assignments.error) throw assignments.error;
  return courseXp(videos.count ?? 0, assignments.count ?? 0);
}

// Course XP + the best score of every lab challenge.
export async function loadEarned(userId: string): Promise<number> {
  const [xp, progress] = await Promise.all([courseXpOf(userId), loadProgress(userId)]);
  return pointsEarned(xp, Object.values(progress).map((p) => p.best));
}

// What the Solution tab may do for this learner on this challenge. "unavailable" while SQL step 12 has not run.
export async function loadSolutionAccess(userId: string | null, slug: string, trackSlug: string): Promise<SolutionAccess> {
  if (!userId) return solutionAccess({ signedIn: false, submitted: false, available: false, unlocked: false, freeUsedInTrack: 0, balance: 0 });
  const { data, error } = await supabaseAdmin.from("lab_solution_unlocks").select("challenge_slug, track_slug, cost").eq("user_id", userId).limit(5000);
  if (error && !isMissingTable(error)) throw error;
  const rows = error ? [] : data ?? [];
  const [submitted, earned] = await Promise.all([hasSubmitted(userId, slug), error ? Promise.resolve(0) : loadEarned(userId)]);
  return solutionAccess({
    signedIn: true, submitted, available: !error,
    unlocked: rows.some((r) => r.challenge_slug === slug),
    freeUsedInTrack: rows.filter((r) => r.track_slug === trackSlug && r.cost === 0).length,
    balance: pointsBalance(earned, [], rows.map((r) => r.cost)),
  });
}

// Spends a free solution or the price, atomically in the database (lab_unlock_solution). Missing function or table: an error, nothing spent.
export async function unlockSolution(userId: string, slug: string, trackSlug: string): Promise<UnlockOutcome> {
  const earned = await loadEarned(userId);
  const { data, error } = await supabaseAdmin.rpc("lab_unlock_solution", {
    p_user: userId, p_challenge: slug, p_track: trackSlug, p_price: SOLUTION_PRICE, p_free_per_track: FREE_SOLUTIONS_PER_TRACK, p_earned: earned,
  });
  if (error) { console.error("lab solution unlock failed:", error.message); return { ok: false, error: true }; }
  return unlockOutcome(data);
}

// The learner's recent attempts on one challenge, newest first (history panel).
export async function myAttempts(userId: string, challengeSlug: string) {
  const { data, error } = await supabaseAdmin.from("lab_attempts").select("passed, total, score, hints_used, created_at")
    .eq("user_id", userId).eq("challenge_slug", challengeSlug).order("created_at", { ascending: false }).limit(20);
  if (error) { if (isMissingTable(error)) return []; throw error; }
  return (data ?? []).map((r) => ({ passed: r.passed, total: r.total, score: r.score, hintsUsed: r.hints_used, at: r.created_at }));
}

// ---- the admin's learner preview (docs/architecture/labs-import-and-preview.md section 4); only behind the admin check ----
export async function loadPreviewCatalog(): Promise<PreviewTrack[]> {
  const [t, c] = await Promise.all([
    supabaseAdmin.from("content_docs").select("key, status, doc").eq("kind", "lab_track").limit(200),
    supabaseAdmin.from("content_docs").select("key, status, doc").eq("kind", "lab_challenge").limit(2000),
  ]);
  if (t.error) throw t.error;
  if (c.error) throw c.error;
  return previewCatalog(
    (t.data ?? []).map((r) => ({ slug: r.key, status: r.status, doc: r.doc })) as TrackRow[],
    (c.data ?? []).map((r) => ({ slug: r.key, status: r.status, doc: r.doc })) as PreviewChallengeRow[],
  );
}

// The DRAFT of any challenge, with whether learners see it and why not. Null when it does not exist.
export async function loadPreviewChallenge(slug: string) {
  const { data: row, error } = await supabaseAdmin.from("content_docs").select("key, status, doc").eq("kind", "lab_challenge").eq("key", slug).maybeSingle();
  if (error) throw error;
  const doc = row?.doc as PreviewChallengeRow["doc"] | undefined;
  if (!row || !doc?.draft || typeof doc.trackSlug !== "string" || !LEARNER_KINDS.includes(doc.kind)) return null;
  const { data: track, error: trackError } = await supabaseAdmin.from("content_docs").select("status").eq("kind", "lab_track").eq("key", doc.trackSlug).maybeSingle();
  if (trackError) throw trackError;
  return { body: doc.draft, trackSlug: doc.trackSlug, kind: doc.kind, status: row.status as string, ...challengePreviewNote(track?.status ?? null, { status: row.status, doc }) };
}
