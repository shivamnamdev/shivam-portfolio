// lib/labs/reportStore.ts
// Server only. Reads what the admin Labs report counts (lib/labs/report.ts). The table may be missing until SQL step 11b runs: then an empty report says so.
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { labsReport, type AttemptRow, type ChallengeInfo } from "./report";
import { isMissingTable } from "./learner";

const MAX_ROWS = 50_000;

export async function labsReportData() {
  const [a, c] = await Promise.all([
    supabaseAdmin.from("lab_attempts").select("user_id, challenge_slug, passed, total, hints_used").limit(MAX_ROWS + 1),
    supabaseAdmin.from("content_docs").select("key, status, doc").eq("kind", "lab_challenge").limit(2000),
  ]);
  if (c.error) throw c.error;
  const challenges: ChallengeInfo[] = (c.data ?? []).map((r) => ({ slug: r.key, status: r.status, title: String((r.doc as { title?: unknown })?.title ?? r.key), trackSlug: String((r.doc as { trackSlug?: unknown })?.trackSlug ?? "") }));
  if (a.error) {
    if (!isMissingTable(a.error)) throw a.error;
    return { rows: labsReport([], challenges), total: 0, truncated: false, note: "No attempts are stored yet: the lab_attempts table is missing (SQL step 11b)." };
  }
  const rows = (a.data ?? []) as AttemptRow[];
  return { rows: labsReport(rows.slice(0, MAX_ROWS), challenges), total: Math.min(rows.length, MAX_ROWS), truncated: rows.length > MAX_ROWS };
}
