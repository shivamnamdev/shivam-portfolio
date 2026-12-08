import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { badRequest, handle, ok } from "@/lib/adminApi/envelope";
import { limitWrites } from "@/lib/adminApi/request";
import { arrayOf, bool, optional, parseObject, readBody, slug } from "@/lib/adminApi/validate";
import { getRow, insertRow } from "@/lib/adminApi/docStore";
import { writeAudit } from "@/lib/adminApi/audit";
import { newChallengeDoc } from "@/lib/adminApi/labs";
import { challengeNote } from "@/lib/adminApi/labsStore";
import { assertChallenge, challengeShape } from "@/lib/labs/schema";
import { gitChallenge, importRequestProblem, labSources, pythonChallenge, trackDoc, trackSlugFor, type LabSource } from "@/lib/labs/importLabs";
import { gradeGit } from "@/lib/labs/gradeCommands";
import { runPythonChecks } from "@/lib/labs/runPython";
import type { ChallengeBody, CommandSolution, GitStarter, PythonCheck } from "@/lib/labs/types";
import { courseCurriculumMap } from "@/data/learning-content";

// Open Labs slice L6 (docs/architecture/open-labs.md section 18), owner only: copies the labs of data/learning-content.ts into Open Labs as
// DRAFT challenges, in draft tracks tied to their course. Dry run unless `apply`; a dry run reads no file. Apply makes at most BATCH new
// challenges a call (each one fetches its files and runs its solution); `slugs` names the ones to make (the screen sends the owner's
// ticks in calls of 5). An existing challenge
// is never changed. Nothing is published.
export const maxDuration = 60;
const BATCH = 5;
const TIME_BUDGET_MS = 40_000;
const MAX_FILE = 200_000;

async function find(kind: "lab_track" | "lab_challenge", key: string) {
  try { return await getRow(kind, key); } catch (e) { if ((e as { status?: number }).status !== 404) throw e; return null; }
}

// Only raw.githubusercontent.com over https, 10 seconds and 200 KB each.
async function fetchText(url: string | undefined): Promise<string> {
  if (!url) return "";
  const u = new URL(url);
  if (u.protocol !== "https:" || u.hostname !== "raw.githubusercontent.com") throw new Error("only raw.githubusercontent.com files are read");
  const res = await fetch(u, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
  if (!res.ok) throw new Error(`a file could not be read (HTTP ${res.status})`);
  const text = await res.text();
  if (text.length > MAX_FILE) throw new Error("a file is larger than 200 KB");
  return text;
}
const json = (text: string, what: string): unknown => { try { return JSON.parse(text.trim()); } catch { throw new Error(`${what} is not valid JSON`); } };

// Runs the solution once with no input; returns what it printed, or why it stopped.
async function solutionOutput(code: string): Promise<{ output: string; failed?: string }> {
  const probe: PythonCheck = { id: "o", name: "output", visibility: "sample", kind: "stdout", stdin: "", expected: "", compare: "exact" };
  const run = await runPythonChecks(code, [probe]);
  if (run.status === "timeout") return { output: "", failed: "it ran longer than 20 seconds" };
  if (run.status === "error") return { output: "", failed: "it could not be run" };
  const actual = run.results[0]?.actual ?? "";
  const err = /\n?\[([A-Za-z]*(?:Error|Exception|Exit|Interrupt)[^\]]*)\]$/.exec(actual);
  return err ? { output: actual.slice(0, err.index), failed: err[1] } : { output: actual };
}

async function build(src: LabSource): Promise<{ body: ChallengeBody; notes: string[]; passes: boolean } | { skip: string }> {
  if (src.kind === "python") {
    const [statement, solution] = await Promise.all([fetchText(src.rawUrl), fetchText(src.solutionUrl)]);
    const out = await solutionOutput(solution);
    const r = pythonChallenge(src, { statement, solution }, out);
    return { ...r, passes: !out.failed && !!out.output.trim() && out.output.length < 2000 };
  }
  const [instructions, seed, expected, validator, solution] = await Promise.all([src.instructionsUrl, src.starterRepoUrl, src.expectedStateUrl, src.validatorUrl, src.solutionUrl].map(fetchText));
  const r = gitChallenge(src, { instructions, seed: json(seed, "the starting repository"), expected: expected ? json(expected, "the expected state") : undefined, validator: validator ? json(validator, "the validator") : undefined, solution });
  if ("skip" in r) return r;
  const graded = gradeGit((r.body.starter as GitStarter).repo, r.body.checks, (r.body.solution as CommandSolution).commands);
  return { ...r, passes: graded.every((g) => g.pass) };
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const actor = await authorize(req, "import:run");
    const body = parseObject(await readBody(req), { courses: optional(arrayOf(slug, { min: 1, max: 20 })), slugs: optional(arrayOf(slug, { min: 1, max: BATCH })), apply: optional(bool) });
    const apply = body.apply === true;
    if (apply) await limitWrites(actor);

    const all = labSources(courseCurriculumMap as never);
    const unknown = (body.courses ?? []).filter((c) => !all.some((s) => s.course === c));
    if (unknown.length) throw badRequest(`No labs for: ${unknown.join(", ")}`, { courses: "unknown course" });
    const sources = body.courses ? all.filter((s) => body.courses!.includes(s.course)) : all;
    const problem = importRequestProblem({ apply, slugs: body.slugs }, sources);
    if (problem) throw badRequest(problem, { slugs: problem });
    const picked = (src: LabSource) => !body.slugs || body.slugs.includes(src.slug);

    const started = Date.now();
    const tracksMade = new Set<string>();
    const results: { slug: string; title: string; course: string; kind: string; action: "create" | "created" | "exists" | "skipped" | "failed"; passes?: boolean; notes: string[] }[] = [];
    let made = 0;
    for (const src of sources) {
      const base = { slug: src.slug, title: src.title, course: src.course, kind: src.kind };
      if (src.skip) { results.push({ ...base, action: "skipped", notes: [src.skip] }); continue; }
      if (await find("lab_challenge", src.slug)) { results.push({ ...base, action: "exists", notes: ["already in Open Labs; left as it is"] }); continue; }
      if (!apply || !picked(src) || made >= BATCH || Date.now() - started > TIME_BUDGET_MS) { results.push({ ...base, action: "create", notes: src.notes }); continue; }
      try {
        const r = await build(src);
        if ("skip" in r) { results.push({ ...base, action: "skipped", notes: [r.skip] }); continue; }
        parseObject(r.body, challengeShape(src.kind));   // the same checks as an author's save
        assertChallenge(src.kind, r.body);
        const trackSlug = trackSlugFor(src.course, src.kind);
        if (!tracksMade.has(trackSlug) && !(await find("lab_track", trackSlug))) {
          const t = await insertRow("lab_track", trackSlug, trackDoc(src.course, src.kind, 100) as unknown as Record<string, unknown>, actor.id);
          await writeAudit({ actor, action: "import", resource: "lab_track", resourceId: trackSlug, after: { version: t.version, status: t.status } });
        }
        tracksMade.add(trackSlug);
        const row = await insertRow("lab_challenge", src.slug, newChallengeDoc(trackSlug, src.kind, r.body) as unknown as Record<string, unknown>, actor.id);
        await writeAudit({ actor, action: "import", resource: "lab_challenge", resourceId: src.slug, after: challengeNote(row) });
        made++;
        results.push({ ...base, action: "created", passes: r.passes, notes: r.notes });
      } catch (e) {
        const message = (e as { message?: string }).message ?? "could not be imported";
        results.push({ ...base, action: "failed", notes: [message.slice(0, 200)] });
      }
    }
    const remaining = results.filter((r) => r.action === "create").length;
    return ok({ dryRun: !apply, created: made, remaining, results });
  });
}
