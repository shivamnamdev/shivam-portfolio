// lib/labs/learnerStore.ts
// Server only. Database reads and writes for the learner Labs routes (app/api/labs/*). The rules are in ./learner.ts.
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { attemptRow, catalogView, liveChallenge, progressFrom, type CatalogTrack, type ChallengeRow, type Progress, type TrackRow } from "./learner";

const MISSING_TABLE = "42P01";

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
  if (error) { console.error("lab attempt not saved:", error.code === MISSING_TABLE ? "table lab_attempts missing (run SQL step 11b)" : error.message); return false; }
  return true;
}

// A learner's progress over every challenge. An empty map when the table is missing (SQL 11b not run yet).
export async function loadProgress(userId: string): Promise<Progress> {
  const { data, error } = await supabaseAdmin.from("lab_attempts").select("challenge_slug, score, passed, total").eq("user_id", userId).limit(5000);
  if (error) { if (error.code === MISSING_TABLE) return {}; throw error; }
  return progressFrom(data ?? []);
}

export async function hasSubmitted(userId: string, challengeSlug: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("lab_attempts").select("id").eq("user_id", userId).eq("challenge_slug", challengeSlug).limit(1);
  if (error) { if (error.code === MISSING_TABLE) return false; throw error; }
  return (data ?? []).length > 0;
}

// The learner's recent attempts on one challenge, newest first (history panel).
export async function myAttempts(userId: string, challengeSlug: string) {
  const { data, error } = await supabaseAdmin.from("lab_attempts").select("passed, total, score, hints_used, created_at")
    .eq("user_id", userId).eq("challenge_slug", challengeSlug).order("created_at", { ascending: false }).limit(20);
  if (error) { if (error.code === MISSING_TABLE) return []; throw error; }
  return (data ?? []).map((r) => ({ passed: r.passed, total: r.total, score: r.score, hintsUsed: r.hints_used, at: r.created_at }));
}
