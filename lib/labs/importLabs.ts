// lib/labs/importLabs.ts
// Open Labs slice L6 (docs/architecture/open-labs.md section 18): turns the labs the courses already use (data/learning-content.ts, files on
// raw.githubusercontent.com) into DRAFT challenges. Pure: the route fetches the files and runs the Python solutions, then hands the texts here.
// Nothing here publishes; the owner reviews every imported challenge.
import { LIMITS, type ChallengeBody, type Check, type GitRepoState, type GitRule } from "./types";

export type LabSource = {
  course: string; title: string; kind: "python" | "git"; slug: string; order: number;
  rawUrl?: string; solutionUrl?: string; instructionsUrl?: string; starterRepoUrl?: string; expectedStateUrl?: string; validatorUrl?: string;
  skip?: string;                        // why this one cannot be imported (a Word file, an exam, no solution)
  notes: string[];
};
type FileAssignment = {
  title?: string; labType?: string; rawUrl?: string; solutionUrl?: string; starterCodeUrl?: string; instructionsUrl?: string;
  starterRepoUrl?: string; expectedStateUrl?: string; validatorUrl?: string; carryOverCode?: boolean; isExam?: boolean;
};

const ASCII = /[^\x20-\x7e]/g;
export function slugify(text: string, max = 60): string {
  return text.normalize("NFKD").replace(ASCII, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/, "");
}
export const trackSlugFor = (course: string, kind: "python" | "git") => `${slugify(course, 70)}-${kind}-practice`;
export const challengeSlugFor = (course: string, title: string) => `${slugify(course, 40)}-${slugify(title, 55) || "lab"}`;
const isDocx = (u?: string) => !!u && /\.docx?(\?|$)/i.test(u);

// Every assignment of every course in the data file, in course and lesson order, once (the same file can sit in several lessons).
export function labSources(map: Record<string, { githubAssignments?: Record<string, FileAssignment> }[]>): LabSource[] {
  const out: LabSource[] = [];
  const seen = new Set<string>();
  const slugs = new Set<string>();
  const uniqueSlug = (s: string) => { let x = s, n = 2; while (slugs.has(x)) x = `${s}-${n++}`; slugs.add(x); return x; };
  for (const [course, modules] of Object.entries(map)) {
    let order = 0;
    for (const m of modules ?? []) for (const a of Object.values(m.githubAssignments ?? {})) {
      if (!a || typeof a !== "object" || !a.title) continue;
      const kind: "python" | "git" = a.labType === "git" || a.instructionsUrl ? "git" : "python";
      const key = `${course}|${kind === "git" ? a.instructionsUrl : a.rawUrl}|${a.solutionUrl}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const notes: string[] = [];
      let skip: string | undefined;
      if (a.isExam) skip = "an exam (exams stay in the course)";
      else if (kind === "python" && (!a.rawUrl || !a.solutionUrl)) skip = "no assignment or solution file";
      else if (kind === "python" && isDocx(a.rawUrl)) skip = "the assignment is a Word file (copy its text into a challenge by hand)";
      else if (kind === "python" && !/\.py(\?|$)/i.test(a.solutionUrl ?? "")) skip = "the solution is not a .py file";
      else if (kind === "git" && (!a.instructionsUrl || !a.starterRepoUrl)) skip = "no instructions or starting repository file";
      if (a.carryOverCode) notes.push("continues the code of an earlier lesson in the course; check the statement stands on its own");
      out.push({
        course, title: a.title, kind, slug: uniqueSlug(challengeSlugFor(course, a.title)), order: order++, notes, ...(skip ? { skip } : {}),
        ...Object.fromEntries((["rawUrl", "solutionUrl", "instructionsUrl", "starterRepoUrl", "expectedStateUrl", "validatorUrl"] as const).filter((k) => a[k]).map((k) => [k, a[k]])),
      });
    }
  }
  return out;
}

const cap = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);
const clean = (s: string) => s.replace(/\r\n?/g, "\n").replace(/\u0000/g, "");
const base = (src: LabSource) => ({ title: cap(src.title.replace(/[\u0000-\u001f\u007f]/g, " ").trim(), LIMITS.title), difficulty: "easy" as const, tags: [] as string[], points: 10, order: src.order, open: false, hints: [] as string[] });

// Every imported Python lab gets this note (the course assignments are worksheets); the import screen shows it once above the table.
export const WORKSHEET_NOTE = "a worksheet of several questions: split it or edit the statement before publishing";

// The owner's pick on the import screen (docs/architecture/labs-import-and-preview.md section 2): `slugs` names at most 5 labs to create and
// only makes sense with apply (a preview always lists everything). Returns why the request is refused, or null.
export function importRequestProblem(req: { apply: boolean; slugs?: string[] }, sources: { slug: string }[]): string | null {
  if (!req.slugs) return null;
  if (!req.apply) return "slugs only go with apply: a preview always lists every lab";
  const unknown = req.slugs.filter((s) => !sources.some((x) => x.slug === s));
  return unknown.length ? `Not in the data files: ${unknown.join(", ")}` : null;
}

// ---- Python ----
// `output` is what the solution printed when run once with no input; `failed` names the error when it did not finish.
export function pythonChallenge(src: LabSource, files: { statement: string; solution: string }, run: { output: string; failed?: string }): { body: ChallengeBody; notes: string[] } {
  const notes = [...src.notes];
  const expected = clean(run.output).replace(/\s+$/, "");
  if (run.failed) notes.push(`the solution did not run to the end without input (${cap(run.failed, 120)}); write the tests by hand`);
  else if (!expected) notes.push("the solution prints nothing; write the tests by hand");
  else if (expected.length >= 2000) notes.push("the solution prints a lot; check the test's expected output");
  notes.push(WORKSHEET_NOTE);
  return {
    notes,
    body: {
      ...base(src),
      statementMd: cap(clean(files.statement).trim() || src.title, LIMITS.statement),
      starter: { code: "# Write your answer here\n" },
      checks: [{ id: "t1", name: "Prints the expected output", visibility: "sample", kind: "stdout", stdin: "", expected: cap(expected, LIMITS.expected), compare: "trim" }],
      solution: { code: cap(clean(files.solution), LIMITS.code) },
    },
  };
}

// ---- Git ----
// repo-seed.json: { branch, branches, files, commits, ... }. Only an empty seed is read; one with commits is rebuilt by hand.
export function seedToRepo(seed: unknown): GitRepoState | string {
  if (!seed || typeof seed !== "object" || Array.isArray(seed)) return "the starting repository file is not a JSON object";
  const s = seed as Record<string, unknown>;
  if (Array.isArray(s.commits) && s.commits.length) return "the starting repository has commits; build it with the repository builder";
  const branch = typeof s.branch === "string" && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(s.branch) ? s.branch : "main";
  const files: Record<string, string> = {};
  if (s.files && typeof s.files === "object" && !Array.isArray(s.files)) for (const [p, t] of Object.entries(s.files as Record<string, unknown>)) if (typeof t === "string") files[p] = cap(clean(t), LIMITS.fileText);
  return { commits: [], branches: {}, head: { branch }, files, initialized: false };
}

type Step = { command?: unknown; check?: unknown; value?: unknown };
// expected-state.json and validator.json to our checks. A staged file is a moment, not an end state, so those are reported, not imported.
export function gitChecks(expected: unknown, validator: unknown, branchName: string): { checks: Check[]; notes: string[] } {
  const checks: Check[] = [];
  const notes: string[] = [];
  const keys = new Set<string>();
  type Part = { kind: "git-state"; rule: GitRule } | { kind: "used-command"; command: string; mustUse: boolean };
  const add = (key: string, name: string, c: Part) => {
    if (keys.has(key) || checks.length >= LIMITS.checks) return;
    keys.add(key);
    checks.push({ id: `t${checks.length + 1}`, name: cap(name, 80), visibility: checks.length ? "hidden" : "sample", ...c } as Check);
  };
  const sub = (cmd: unknown) => { const w = String(cmd ?? "").trim().split(/\s+/); return w[0] === "git" && w[1] && /^[a-z-]+$/.test(w[1]) ? w[1] : null; };
  const e = expected && typeof expected === "object" && !Array.isArray(expected) ? expected as Record<string, unknown> : {};
  const branch = typeof e.branch === "string" ? e.branch : branchName;
  if (typeof e.branch === "string") add("head", `On branch ${branch}`, { kind: "git-state", rule: { type: "head-on", branch } });
  if (typeof e.minCommits === "number" && e.minCommits > 0) add("count", `At least ${e.minCommits} commit${e.minCommits === 1 ? "" : "s"}`, { kind: "git-state", rule: { type: "commit-count", branch, min: Math.min(1000, Math.floor(e.minCommits)) } });
  const message = (text: string) => add(`msg:${text.toLowerCase()}`, `A commit mentions "${text}"`, { kind: "git-state", rule: { type: "commit-message-contains", branch, text: cap(text, 200) } });
  if (typeof e.requiredCommitMessageContains === "string" && e.requiredCommitMessageContains.trim()) message(e.requiredCommitMessageContains.trim());
  for (const f of Array.isArray(e.requiredFiles) ? e.requiredFiles : []) if (typeof f === "string" && f.trim()) add(`file:${f}`, `${f} exists`, { kind: "git-state", rule: { type: "file-exists", path: f.trim() } });
  if (Array.isArray(e.requiredStagedFiles) && e.requiredStagedFiles.length) notes.push(`not imported: files that must be staged at the end (${e.requiredStagedFiles.join(", ")})`);
  const used = (cmd: unknown) => { const s = sub(cmd); if (s) add(`cmd:${s}`, `Uses git ${s}`, { kind: "used-command", command: `git-${s}`, mustUse: true }); };
  for (const c of Array.isArray(e.requiredCommands) ? e.requiredCommands : []) used(c);
  const steps: Step[] = validator && typeof validator === "object" && Array.isArray((validator as { steps?: unknown }).steps) ? (validator as { steps: Step[] }).steps : [];
  let staged = 0;
  for (const st of steps) {
    const check = String(st?.check ?? "");
    if (check === "commits_min" && typeof st.value === "number" && st.value > 0) add("count", `At least ${st.value} commits`, { kind: "git-state", rule: { type: "commit-count", branch, min: Math.floor(st.value) } });
    else if (check === "commit_message_contains" && typeof st.value === "string" && st.value.trim()) message(st.value.trim());
    else if (check === "file_staged") staged++;
    else if (check === "command_executed" || check === "output_contains" || check === "output_not_empty") used(st.command);
  }
  if (staged) notes.push(`not imported: ${staged} "file is staged" step${staged === 1 ? "" : "s"} (the end state is checked instead)`);
  if (!checks.length) notes.push("no test could be read; add the tests by hand");
  return { checks, notes };
}

// The commands of a solution or instructions file: numbered lines ("3. git status  ← check") and lines of code blocks. A block that follows
// "Create `file`" or "Update `file`" and holds no commands is the file's content, written with echo so the simulator can replay it.
const COMMAND_WORDS = new Set(["git", "touch", "echo", "cat", "ls", "rm", "pwd"]);
export function commandsFrom(md: string): string[] {
  const out: string[] = [];
  const lines = clean(md).split("\n");
  let inBlock = false, block: string[] = [], target: string | null = null;
  const isCommand = (l: string) => COMMAND_WORDS.has(l.trim().split(/\s+/)[0]);
  const flush = () => {
    const body = block.filter((l) => l.trim() !== "");
    if (target && body.length && !body.some(isCommand)) {
      if (body.every((l) => !l.includes("'"))) body.forEach((l, i) => out.push(`echo '${l}' ${i ? ">>" : ">"} ${target}`));
    } else for (const l of body) if (isCommand(l)) out.push(l.trim());
    block = []; target = null;
  };
  let pending: string | null = null;
  for (const raw of lines) {
    if (/^\s*```/.test(raw)) {
      if (inBlock) { flush(); inBlock = false; } else { inBlock = true; target = pending; pending = null; }
      continue;
    }
    if (inBlock) { block.push(raw); continue; }
    const file = /\b(?:create|update|add to|edit)\b[^`]*`([^`\s]+\.[A-Za-z0-9]+)`/i.exec(raw);
    if (file) { pending = file[1]; continue; }
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(raw);
    if (numbered) { const cmd = numbered[1].split("←")[0].trim(); if (isCommand(cmd)) out.push(cmd); }
  }
  return out.filter((c) => c.length <= LIMITS.command).slice(0, LIMITS.commands);
}

export function gitChallenge(src: LabSource, files: { instructions: string; seed: unknown; expected?: unknown; validator?: unknown; solution?: string }): { body: ChallengeBody; notes: string[] } | { skip: string } {
  const repo = seedToRepo(files.seed);
  if (typeof repo === "string") return { skip: repo };
  const { checks, notes } = gitChecks(files.expected, files.validator, "branch" in repo.head ? repo.head.branch : "main");
  const fromSolution = files.solution ? commandsFrom(files.solution) : [];
  const commands = fromSolution.length ? fromSolution : commandsFrom(files.instructions);
  if (!commands.length) notes.push("no commands found for the solution; record it with the solution recorder");
  return {
    notes: [...src.notes, ...notes],
    body: {
      ...base(src),
      statementMd: cap(clean(files.instructions).trim() || src.title, LIMITS.statement),
      starter: { repo },
      checks: checks.length ? checks : [{ id: "t1", name: "Repository started", visibility: "sample", kind: "used-command", command: "git-init", mustUse: true }],
      solution: { commands: commands.length ? commands : ["git init"] },
    },
  };
}

// Tracks the import makes (as drafts): one per course and lab kind, tied to the course for the "Practice this course" link.
export function trackDoc(course: string, kind: "python" | "git", order: number) {
  const name = course.split("-").map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
  return { title: cap(`${name} practice`, LIMITS.title), kind, courseSlug: course, description: `Practice for the ${name} course, imported from its labs.`, order };
}
