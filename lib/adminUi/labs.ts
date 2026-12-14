// lib/adminUi/labs.ts
// Pure helpers behind the Labs admin screens (Open Labs slice L2): form <-> API body mapping, early hints, and a starter template for a new
// challenge. The server decides every rule (lib/labs/schema.ts); unit tests run the same inputs through the server validators (drift guards).
// The server modules import next/server, so the rules are mirrored here, not imported. lib/labs/types and learnerView are pure and shared.
import { isSlug, sameJson } from "./forms";
import { fileNameProblem, filesProblem } from "../labs/files";
import type { CheckResult, FileMap, PythonCheck, CompareMode, ChallengeBody, Check, CodeRule, Difficulty, FsNode, FsRule, GitRepoState, GitRule, LabKind, LinuxStarter } from "../labs/types";
import { lookup } from "../labs/evaluate";
import { MAX_ACTUAL } from "../labs/pythonGrader";
import type { PublishCheck } from "../adminApi/labs";

export const KIND_LABEL: Record<LabKind, string> = { python: "Python", git: "Git", linux: "Linux" };
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
export const CHECK_KIND_LABEL: Record<Check["kind"], string> = {
  stdout: "Output matches", call: "Function returns", file: "File written", code: "Rule about the code", "git-state": "Repository state", "fs-state": "File state", "used-command": "Command used",
};
export const CHECK_KINDS_FOR: Record<LabKind, Check["kind"][]> = { python: ["stdout", "call", "file", "code"], git: ["git-state", "used-command"], linux: ["fs-state", "used-command"] };

// ---- views the API returns ----
export type TrackView = { slug: string; status: string; version: number; title: string; kind: LabKind; courseSlug?: string; description?: string; order?: number; updatedAt: string };
export type ChallengeView = {
  slug: string; status: string; version: number; trackSlug: string; kind: LabKind; title: string; draft: ChallengeBody; published: ChallengeBody | null;
  publishedAt: string | null; hasUnpublishedChanges: boolean; updatedAt: string; publishCheck?: PublishCheck | null;
};
export type VerifyView = { results: { id: string; name: string; visibility: string; pass: boolean; actual?: string }[]; passed: number; total: number; allPassed: boolean };

// ---- track form ----
export type TrackForm = { slug: string; kind: LabKind; title: string; description: string; courseSlug: string; order: string };
export const emptyTrackForm = (): TrackForm => ({ slug: "", kind: "python", title: "", description: "", courseSlug: "", order: "0" });
export const trackToForm = (t: TrackView): TrackForm => ({ slug: t.slug, kind: t.kind, title: t.title, description: t.description ?? "", courseSlug: t.courseSlug ?? "", order: String(t.order ?? 0) });

export function trackProblems(f: TrackForm, creating: boolean): string[] {
  const out: string[] = [];
  if (creating && !isSlug(f.slug.trim())) out.push("The slug needs lower-case letters, numbers, - or _ (up to 100 characters)");
  if (!f.title.trim()) out.push("The title is required");
  else if (f.title.trim().length > 120 || /[\u0000-\u001f\u007f]/.test(f.title)) out.push("The title must be one line of at most 120 characters");
  if (f.description.length > 1000) out.push("The description must be at most 1,000 characters");
  if (f.courseSlug.trim() && !isSlug(f.courseSlug.trim())) out.push("The course link must be a course slug, or empty");
  if (!/^\d{1,6}$/.test(f.order.trim())) out.push("The order must be a whole number from 0");
  return out;
}
// The body for create (with slug and kind) or for an update (only what changed; null-free).
export function trackBody(f: TrackForm, creating: boolean, before?: TrackView): Record<string, unknown> {
  const all: Record<string, unknown> = { title: f.title.trim(), description: f.description, order: Number(f.order.trim()), ...(f.courseSlug.trim() ? { courseSlug: f.courseSlug.trim() } : {}) };
  if (creating) return { slug: f.slug.trim(), kind: f.kind, ...all };
  const b = before ? trackToForm(before) : null;
  return Object.fromEntries(Object.entries(all).filter(([k, v]) => !b || !sameJson(v, k === "order" ? Number(b.order) : (b as unknown as Record<string, unknown>)[k])));
}

// ---- challenge form ----
// One row of the tests table. Fields that do not apply to the row's kind are ignored when the body is built.
export type CheckRow = {
  id: string; name: string; visibility: "sample" | "hidden"; kind: Check["kind"];
  stdin: string; expected: string; compare: CompareMode;   // stdout
  setup: string; call: string;                                                 // call (+ expected)
  path: string;                                                                // file: the file the program writes (+ stdin, expected, compare)
  files: FileRow[];                                                            // stdout, call, file: files for this test only (replace the lab's of the same name)
  ruleJson: string;                                                            // git-state, fs-state
  command: string; mustUse: boolean;                                           // used-command
};
export type FileRow = { name: string; text: string };
export type ChallengeForm = {
  title: string; difficulty: Difficulty; tags: string; points: string; order: string; open: boolean;
  statementMd: string; constraintsMd: string; timeLimitMs: string;
  starterCode: string; stdinSample: string; starterFiles: FileRow[];            // python
  starterJson: string; cwd: string;                                             // git (repo JSON), linux (tree JSON + cwd)
  solutionCode: string; solutionCommands: string; explanationMd: string;       // python code, or one command per line
  hints: string[]; checks: CheckRow[];
};

export const emptyCheckRow = (kind: Check["kind"], id: string, visibility: "sample" | "hidden" = "sample"): CheckRow => ({
  id, name: visibility === "sample" ? `Sample ${id.replace(/\D/g, "") || 1}` : `Test ${id.replace(/\D/g, "") || 1}`, visibility, kind,
  stdin: "", expected: "", compare: "trim", setup: "", call: "", path: "", files: [], ruleJson: "", command: "", mustUse: true,
});
// The next free id, t1, t2, ... (ids must be unique inside a challenge).
export function nextCheckId(rows: Pick<CheckRow, "id">[]): string {
  const used = new Set(rows.map((r) => r.id));
  for (let i = 1; ; i++) if (!used.has(`t${i}`)) return `t${i}`;
}

export const filesToRows = (f: FileMap | undefined): FileRow[] => Object.entries(f ?? {}).map(([name, text]) => ({ name, text }));
// Rows to the stored map. A row with no name and no text is an empty line of the editor and is left out.
export function rowsToFiles(rows: FileRow[]): FileMap {
  const out: FileMap = {};
  for (const r of rows) if (r.name.trim() || r.text) out[r.name.trim()] = r.text;
  return out;
}
const withFiles = (rows: FileRow[]) => { const f = rowsToFiles(rows); return Object.keys(f).length ? { files: f } : {}; };
// Problems with a list of file rows; an empty list means they look fine.
export function fileRowProblems(rows: FileRow[], where: string): string[] {
  const used = rows.filter((r) => r.name.trim() || r.text);
  const names = used.map((r) => r.name.trim());
  if (new Set(names).size !== names.length) return [`${where}: two files have the same name`];
  const p = filesProblem(rowsToFiles(rows));
  return p ? [`${where}: ${p}`] : [];
}

function checkToRow(c: Check): CheckRow {
  const row = emptyCheckRow(c.kind, c.id, c.visibility);
  row.name = c.name;
  if (c.kind === "stdout") Object.assign(row, { stdin: c.stdin ?? "", expected: c.expected, compare: c.compare, files: filesToRows(c.files) });
  if (c.kind === "call") Object.assign(row, { setup: c.setup ?? "", call: c.call, expected: c.expected, files: filesToRows(c.files) });
  if (c.kind === "file") Object.assign(row, { stdin: c.stdin ?? "", path: c.path, expected: c.expected, compare: c.compare, files: filesToRows(c.files) });
  if (c.kind === "code" || c.kind === "git-state" || c.kind === "fs-state") row.ruleJson = JSON.stringify(c.rule, null, 2);
  if (c.kind === "used-command") Object.assign(row, { command: c.command, mustUse: c.mustUse });
  return row;
}

export function challengeToForm(b: ChallengeBody, kind: LabKind): ChallengeForm {
  const s = b.starter as Record<string, unknown>;
  const sol = b.solution as Record<string, unknown>;
  return {
    title: b.title, difficulty: b.difficulty, tags: b.tags.join(", "), points: String(b.points), order: String(b.order), open: b.open,
    statementMd: b.statementMd, constraintsMd: b.constraintsMd ?? "", timeLimitMs: b.timeLimitMs ? String(b.timeLimitMs) : "",
    starterCode: kind === "python" ? String(s.code ?? "") : "", stdinSample: kind === "python" ? String(s.stdinSample ?? "") : "", starterFiles: kind === "python" ? filesToRows(s.files as FileMap | undefined) : [],
    starterJson: kind === "git" ? JSON.stringify(s.repo, null, 2) : kind === "linux" ? JSON.stringify(s.tree, null, 2) : "", cwd: kind === "linux" ? String(s.cwd ?? "/") : "",
    solutionCode: kind === "python" ? String(sol.code ?? "") : "", solutionCommands: kind === "python" ? "" : ((sol.commands as string[]) ?? []).join("\n"),
    explanationMd: String(sol.explanationMd ?? ""), hints: [...b.hints], checks: b.checks.map(checkToRow),
  };
}

const parseJson = (text: string, what: string): { ok: true; value: unknown } | { ok: false; message: string } => {
  try { return { ok: true, value: JSON.parse(text) }; } catch (e) { return { ok: false, message: `${what} is not valid JSON: ${(e as Error).message}` }; }
};

function rowToCheck(r: CheckRow): { ok: true; value: Check } | { ok: false; message: string } {
  const base = { id: r.id.trim(), name: r.name.trim(), visibility: r.visibility };
  switch (r.kind) {
    case "stdout": return { ok: true, value: { ...base, kind: "stdout", ...(r.stdin ? { stdin: r.stdin } : {}), expected: r.expected, compare: r.compare, ...withFiles(r.files) } };
    case "file": return { ok: true, value: { ...base, kind: "file", ...(r.stdin ? { stdin: r.stdin } : {}), path: r.path.trim(), expected: r.expected, compare: r.compare, ...withFiles(r.files) } };
    case "call": return { ok: true, value: { ...base, kind: "call", ...(r.setup.trim() ? { setup: r.setup } : {}), call: r.call.trim(), expected: r.expected, ...withFiles(r.files) } };
    case "code": case "git-state": case "fs-state": {
      // a new test shows the default rule of its kind
      const text = r.ruleJson.trim() ? r.ruleJson : r.kind === "code" ? codeRuleFormToJson(codeRuleToForm("")) : r.kind === "git-state" ? gitRuleFormToJson(gitRuleToForm("")) : fsRuleFormToJson(fsRuleToForm(""));
      const j = parseJson(text, `The rule of test "${base.name || base.id}"`);
      return j.ok ? { ok: true, value: { ...base, kind: r.kind, rule: j.value } as Check } : j;
    }
    case "used-command": return { ok: true, value: { ...base, kind: "used-command", command: r.command.trim(), mustUse: r.mustUse } };
  }
}

// The whole body the API takes. JSON boxes that do not parse are reported here, before anything is sent.
export function formToBody(f: ChallengeForm, kind: LabKind): { ok: true; body: ChallengeBody } | { ok: false; message: string } {
  const checks: Check[] = [];
  for (const r of f.checks) { const c = rowToCheck(r); if (!c.ok) return c; checks.push(c.value); }
  let starter: ChallengeBody["starter"];
  if (kind === "python") starter = { code: f.starterCode, ...(f.stdinSample ? { stdinSample: f.stdinSample } : {}), ...withFiles(f.starterFiles) };
  else {
    const j = parseJson(f.starterJson, kind === "git" ? "The starting repository" : "The starting file tree");
    if (!j.ok) return j;
    starter = kind === "git" ? { repo: j.value as GitRepoState } : { tree: j.value as FsNode, cwd: f.cwd.trim() || "/" };
  }
  const explanation = f.explanationMd.trim() ? { explanationMd: f.explanationMd } : {};
  const solution = kind === "python" ? { code: f.solutionCode, ...explanation } : { commands: splitLines(f.solutionCommands), ...explanation };
  return {
    ok: true, body: {
      title: f.title.trim(), difficulty: f.difficulty, tags: splitTags(f.tags), points: Number(f.points.trim()), order: Number(f.order.trim()), open: f.open,
      statementMd: f.statementMd, ...(f.constraintsMd.trim() ? { constraintsMd: f.constraintsMd } : {}), ...(f.timeLimitMs.trim() ? { timeLimitMs: Number(f.timeLimitMs.trim()) } : {}),
      starter, checks, hints: f.hints.filter((h) => h.trim()), solution,
    },
  };
}
export const splitTags = (s: string): string[] => s.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
export const splitLines = (s: string): string[] => s.split("\n").map((l) => l.trim()).filter(Boolean);

// Early hints shown before saving (the server is still the judge). An empty list means the form looks fine.
export function challengeProblems(f: ChallengeForm, kind: LabKind): string[] {
  const out: string[] = [];
  if (!f.title.trim()) out.push("The title is required");
  else if (f.title.trim().length > 120 || /[\u0000-\u001f\u007f]/.test(f.title)) out.push("The title must be one line of at most 120 characters");
  if (!f.statementMd.trim()) out.push("The question (statement) is required");
  if (f.statementMd.length > 20_000) out.push("The question must be at most 20,000 characters");
  if (!/^\d{1,4}$/.test(f.points.trim()) || Number(f.points) < 1 || Number(f.points) > 1000) out.push("Points must be a whole number from 1 to 1000");
  if (!/^\d{1,6}$/.test(f.order.trim())) out.push("The order must be a whole number from 0");
  if (f.timeLimitMs.trim() && (!/^\d+$/.test(f.timeLimitMs.trim()) || Number(f.timeLimitMs) < 100 || Number(f.timeLimitMs) > 20_000)) out.push("The time limit must be 100 to 20,000 milliseconds, or empty");
  const tags = splitTags(f.tags);
  if (tags.length > 8) out.push("At most 8 tags");
  if (tags.some((t) => t.length > 30 || !/^[a-z0-9][a-z0-9 _+-]*$/.test(t))) out.push("Tags use lower-case letters, digits, spaces, _, + or - (up to 30 characters each)");
  if (f.hints.filter((h) => h.trim()).length > 5) out.push("At most 5 hints");
  if (f.hints.some((h) => h.length > 500)) out.push("Each hint must be at most 500 characters");
  if (kind === "python" && !f.solutionCode.trim()) out.push("The solution is required (it is run against the tests before publishing)");
  if (kind !== "python" && !splitLines(f.solutionCommands).length) out.push("The solution needs at least one command");
  if (!f.checks.length) out.push("Add at least one test");
  else if (!f.checks.some((c) => c.visibility === "sample")) out.push("At least one test must be a sample, so learners can try before submitting");
  const ids = f.checks.map((c) => c.id.trim());
  if (ids.some((id) => !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(id))) out.push("Each test id uses lower-case letters, digits, - or _ (up to 40 characters)");
  if (new Set(ids).size !== ids.length) out.push("Two tests have the same id");
  if (f.checks.some((c) => !c.name.trim())) out.push("Every test needs a name");
  if (f.checks.some((c) => !CHECK_KINDS_FOR[kind].includes(c.kind))) out.push(`A ${KIND_LABEL[kind]} challenge can only use: ${CHECK_KINDS_FOR[kind].map((k) => CHECK_KIND_LABEL[k]).join(", ")}`);
  if (kind === "python") {
    out.push(...fileRowProblems(f.starterFiles, "Files"));
    for (const c of f.checks) out.push(...fileRowProblems(c.files, `Test "${c.name || c.id}" files`));
    if (f.checks.some((c) => c.kind === "file" && fileNameProblem(c.path.trim()))) out.push("A \"File written\" test needs the name of the file the program writes, for example report.txt");
  }
  if (f.checks.some((c) => c.kind === "call" && !c.call.trim())) out.push("A \"Function returns\" test needs the call, for example add(2, 3)");
  if (f.checks.some((c) => c.kind === "used-command" && !/^[A-Za-z0-9._-]{1,40}$/.test(c.command.trim()))) out.push("A \"Command used\" test needs one command word, for example grep");
  return out;
}

// Only the parts of the draft that changed (so an update never resends what is already stored).
export function challengeChanges(before: ChallengeBody, after: ChallengeBody): Partial<ChallengeBody> {
  const out: Record<string, unknown> = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof ChallengeBody>;
  for (const k of keys) if (!sameJson(before[k], after[k]) && after[k] !== undefined) out[k] = after[k];
  return out as Partial<ChallengeBody>;
}

// A new challenge starts from a small working example, so "Run my solution" passes at once and the author edits from there.
export function starterTemplate(kind: LabKind, title: string): ChallengeBody {
  const common = { title, difficulty: "easy" as const, tags: [], points: 10, order: 0, open: false, hints: [] as string[] };
  if (kind === "python") return {
    ...common, statementMd: "Read a name and print a greeting.\n\nExample: for `Asha` print `Hello, Asha!`",
    starter: { code: "name = input()\n# print the greeting below\n" },
    checks: [
      { id: "t1", name: "Sample 1", visibility: "sample", kind: "stdout", stdin: "Asha", expected: "Hello, Asha!", compare: "trim" },
      { id: "t2", name: "Test 2", visibility: "hidden", kind: "stdout", stdin: "Ravi", expected: "Hello, Ravi!", compare: "trim" },
    ],
    solution: { code: "name = input()\nprint(f\"Hello, {name}!\")\n" },
  };
  if (kind === "git") return {
    ...common, statementMd: "Create a branch called `feature` and switch to it.",
    starter: { repo: { commits: [{ id: "c1", message: "Initial commit", parents: [] }], branches: { main: "c1" }, head: { branch: "main" }, files: { "README.md": "# Project\n" } } },
    checks: [
      { id: "t1", name: "feature exists", visibility: "sample", kind: "git-state", rule: { type: "branch-exists", name: "feature" } },
      { id: "t2", name: "On feature", visibility: "hidden", kind: "git-state", rule: { type: "head-on", branch: "feature" } },
    ],
    solution: { commands: ["git switch -c feature"] },
  };
  return {
    ...common, statementMd: "Create a folder called `projects` in your home folder.",
    starter: { tree: { dir: { home: { dir: { learner: { dir: {} } } } } }, cwd: "/home/learner" },
    checks: [{ id: "t1", name: "projects exists", visibility: "sample", kind: "fs-state", rule: { type: "is-dir", path: "/home/learner/projects" } }],
    solution: { commands: ["mkdir projects"] },
  };
}

// ---- git rules as form fields (slice L4) ----
// A git-state test keeps its rule as JSON in the row (ruleJson); the screen shows a type picker and only the fields that type needs.
export type GitRuleField = "name" | "branch" | "path" | "text" | "min" | "max" | "into";
export const GIT_RULE_TYPES: { type: GitRule["type"]; label: string; fields: GitRuleField[] }[] = [
  { type: "branch-exists", label: "A branch exists", fields: ["name"] },
  { type: "branch-absent", label: "A branch does not exist", fields: ["name"] },
  { type: "head-on", label: "The learner is on a branch", fields: ["branch"] },
  { type: "commit-count", label: "A branch has so many commits", fields: ["branch", "min", "max"] },
  { type: "merged", label: "A branch is merged into another", fields: ["branch", "into"] },
  { type: "last-commit-message-contains", label: "The last commit message mentions", fields: ["branch", "text"] },
  { type: "commit-message-contains", label: "A commit message on a branch mentions", fields: ["branch", "text"] },
  { type: "file-exists", label: "A file exists", fields: ["path"] },
  { type: "file-contains", label: "A file contains text", fields: ["path", "text"] },
  { type: "file-equals", label: "A file holds exactly", fields: ["path", "text"] },
];
export const GIT_FIELD_LABEL: Record<GitRuleField, string> = { name: "Branch name", branch: "Branch", path: "File", text: "Text", min: "At least (optional)", max: "At most (optional)", into: "Merged into" };
export type GitRuleForm = { type: GitRule["type"] } & Record<GitRuleField, string>;
const EMPTY_GIT_RULE: GitRuleForm = { type: "branch-exists", name: "", branch: "", path: "", text: "", min: "", max: "", into: "" };

export function gitRuleToForm(json: string): GitRuleForm {
  try {
    const r = JSON.parse(json) as Record<string, unknown>;
    const spec = GIT_RULE_TYPES.find((t) => t.type === r?.type);
    if (!spec) return { ...EMPTY_GIT_RULE };
    const f: GitRuleForm = { ...EMPTY_GIT_RULE, type: spec.type };
    for (const k of spec.fields) if (r[k] !== undefined && r[k] !== null) f[k] = String(r[k]);
    return f;
  } catch { return { ...EMPTY_GIT_RULE }; }
}

// Only the fields of the chosen type go into the rule; min and max become numbers when filled in (the server checks the rest).
export function gitRuleFormToJson(f: GitRuleForm): string {
  const spec = GIT_RULE_TYPES.find((t) => t.type === f.type) ?? GIT_RULE_TYPES[0];
  const rule: Record<string, unknown> = { type: spec.type };
  for (const k of spec.fields) {
    const v = f[k];
    if (k === "min" || k === "max") { if (v.trim() !== "") rule[k] = /^\d+$/.test(v.trim()) ? Number(v.trim()) : v; continue; }
    rule[k] = k === "text" ? v : v.trim();
  }
  return JSON.stringify(rule);
}

// ---- the starting repository (slice L4) ----
export const NEW_PROJECT_REPO: GitRepoState = { commits: [{ id: "c1", message: "Initial commit", parents: [] }], branches: { main: "c1" }, head: { branch: "main" }, files: { "README.md": "# Project\n" } };
// An empty folder before `git init` (slice L6): the learner starts with git init.
export const EMPTY_FOLDER_REPO: GitRepoState = { commits: [], branches: {}, head: { branch: "main" }, files: {}, initialized: false };

// The repository in the JSON box, or null when it is not one (the server validates fully when the draft is saved).
export function parseRepoJson(text: string): GitRepoState | null {
  try {
    const r = JSON.parse(text) as GitRepoState;
    const obj = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
    if (!obj(r) || !Array.isArray(r.commits) || !obj(r.branches) || !obj(r.head) || !obj(r.files)) return null;
    if (!r.commits.every((c) => obj(c) && typeof c.id === "string" && typeof c.message === "string" && Array.isArray(c.parents))) return null;
    const ids = new Set(r.commits.map((c) => c.id));
    if (!Object.values(r.branches).every((t) => typeof t === "string" && ids.has(t))) return null;
    const unborn = r.commits.length === 0;
    if (unborn && Object.keys(r.branches).length) return null;
    if (!("branch" in r.head ? typeof r.head.branch === "string" && (unborn || r.head.branch in r.branches) : !unborn && "detached" in r.head && ids.has(String(r.head.detached)))) return null;
    if (r.initialized !== undefined && (r.initialized !== false || !unborn)) return null;
    if (!Object.values(r.files).every((t) => typeof t === "string")) return null;
    return r;
  } catch { return null; }
}

// ---- file rules as form fields (slice L5) ----
// An fs-state test keeps its rule as JSON in the row (ruleJson), like a git test; the screen shows a type picker and only the fields it needs.
export type FsRuleField = "path" | "text" | "mode";
export const FS_RULE_TYPES: { type: FsRule["type"]; label: string; fields: FsRuleField[] }[] = [
  { type: "exists", label: "A file or folder exists", fields: ["path"] },
  { type: "is-dir", label: "A folder exists", fields: ["path"] },
  { type: "absent", label: "A file or folder does not exist", fields: ["path"] },
  { type: "file-contains", label: "A file contains text", fields: ["path", "text"] },
  { type: "file-equals", label: "A file holds exactly", fields: ["path", "text"] },
  { type: "mode", label: "A file or folder has a mode", fields: ["path", "mode"] },
];
export const FS_FIELD_LABEL: Record<FsRuleField, string> = { path: "Path from / (for example /home/learner/notes.txt)", text: "Text", mode: "Mode (for example 600)" };
export type FsRuleForm = { type: FsRule["type"] } & Record<FsRuleField, string>;
const EMPTY_FS_RULE: FsRuleForm = { type: "exists", path: "", text: "", mode: "" };

export function fsRuleToForm(json: string): FsRuleForm {
  try {
    const r = JSON.parse(json) as Record<string, unknown>;
    const spec = FS_RULE_TYPES.find((t) => t.type === r?.type);
    if (!spec) return { ...EMPTY_FS_RULE };
    const f: FsRuleForm = { ...EMPTY_FS_RULE, type: spec.type };
    for (const k of spec.fields) if (typeof r[k] === "string") f[k] = r[k] as string;
    return f;
  } catch { return { ...EMPTY_FS_RULE }; }
}
export function fsRuleFormToJson(f: FsRuleForm): string {
  const spec = FS_RULE_TYPES.find((t) => t.type === f.type) ?? FS_RULE_TYPES[0];
  const rule: Record<string, unknown> = { type: spec.type };
  for (const k of spec.fields) rule[k] = k === "text" ? f[k] : f[k].trim();
  return JSON.stringify(rule);
}

// ---- the starting files (slice L5) ----
export const NEW_LINUX_START: LinuxStarter = {
  tree: { dir: { home: { dir: { learner: { dir: { "notes.txt": { file: "first note\n" } } } } } } },
  cwd: "/home/learner",
};

// The starting files in the JSON box and the starting folder, or null when they do not fit together (the server validates fully on save).
export function parseLinuxStart(json: string, cwd: string): LinuxStarter | null {
  try {
    const tree = JSON.parse(json) as FsNode;
    if (!tree || typeof tree !== "object" || Array.isArray(tree) || !("dir" in tree) || !tree.dir || typeof tree.dir !== "object") return null;
    const at = cwd.trim() || "/";
    const n = at.startsWith("/") ? lookup(tree, at) : null;
    return n && "dir" in n ? { tree, cwd: at } : null;
  } catch { return null; }
}

// Open Labs L6: the "Labs from the courses' data files" import screen (POST /import/labs).
export type ImportAction = "create" | "created" | "exists" | "skipped" | "failed";
export type ImportItem = { slug: string; title: string; course: string; kind: string; action: ImportAction; passes?: boolean; notes: string[] };
export type ImportResult = { dryRun: boolean; created: number; remaining: number; results: ImportItem[] };
// The state of a row in plain words, with what to do next (docs/architecture/labs-import-and-preview.md section 3). `tone` picks the colour.
export type ImportState = { label: string; next: string; tone: "ready" | "good" | "warn" | "quiet" | "bad" };
export function importState(i: Pick<ImportItem, "action" | "passes">): ImportState {
  switch (i.action) {
    case "create": return { label: "Ready to import", next: "Tick it and import", tone: "ready" };
    case "created": return i.passes === false
      ? { label: "Imported, needs tests", next: "Add tests with input, then publish", tone: "warn" }
      : { label: "Imported, ready to publish", next: "Review the statement, then publish", tone: "good" };
    case "exists": return { label: "Already in Labs", next: "Nothing to do", tone: "quiet" };
    case "skipped": return { label: "Not imported", next: "See the reason", tone: "quiet" };
    default: return { label: "Import failed", next: "See the error, then try again", tone: "bad" };
  }
}
export const IMPORT_LEGEND: { label: string; meaning: string }[] = [
  { label: "Ready to import", meaning: "Not in Labs yet. Tick it and press Import selected." },
  { label: "Imported, ready to publish", meaning: "Made as a draft and its solution passes its test. Review the statement first, then publish." },
  { label: "Imported, needs tests", meaning: "Made as a draft, but its solution fails its one test (usually it reads input()). Publish still publishes it, marked with the failing tests; add tests with the input first so learners can pass." },
  { label: "Already in Labs", meaning: "Imported before. The import never changes a lab that exists." },
  { label: "Not imported", meaning: "The import cannot make it (a Word file, an exam, a missing file). Copy it by hand if you want it." },
  { label: "Import failed", meaning: "Something went wrong while reading its files or running its solution. The error is in the notes." },
];

// Ticked labs go to the API in calls of `size` (5, the server's limit), one after another.
export function importBatches(slugs: string[], size = 5): string[][] {
  const unique = [...new Set(slugs)];
  const out: string[][] = [];
  for (let i = 0; i < unique.length; i += size) out.push(unique.slice(i, i + size));
  return out;
}
export function importProgress(done: number, batch: number, total: number): string {
  return `Importing ${done + 1} to ${Math.min(done + batch, total)} of ${total}`;
}
// A later call reports what an earlier call made as "exists": keep what this session did, take everything else from the newest answer.
export function mergeImport(prev: ImportResult | null, next: ImportResult): ImportResult {
  const before = new Map((prev?.results ?? []).map((i) => [i.slug, i]));
  const results = next.results.map((i) => {
    const p = before.get(i.slug);
    return p && (p.action === "created" || p.action === "failed") && (i.action === "exists" || i.action === "create") ? p : i;
  });
  return { dryRun: next.dryRun, created: results.filter((i) => i.action === "created").length, remaining: results.filter((i) => i.action === "create").length, results };
}
// One line above the table: what the run did and what is left, in plain words.
export function importSummary(r: ImportResult): string {
  const count = (f: (i: ImportItem) => boolean) => r.results.filter(f).length;
  if (r.dryRun) return `Preview, nothing was written: ${count((i) => i.action === "create")} ready to import, ${count((i) => i.action === "exists")} already in Labs, ${count((i) => i.action === "skipped")} not imported.`;
  const made = count((i) => i.action === "created");
  const needs = count((i) => i.action === "created" && i.passes === false);
  const failed = count((i) => i.action === "failed");
  const left = r.remaining ? `${r.remaining} still ready to import.` : "Nothing is left to import.";
  return `${made} imported: ${made - needs} ready to publish, ${needs} ${needs === 1 ? "needs" : "need"} tests${failed ? `, ${failed} failed` : ""}. ${left}`;
}

// ---- "Practice this lesson" picker in the curriculum editor (slice L7) ----
// The options, grouped by track and ordered by title; a saved link to a challenge that is not in the list (deleted, or past the first 100) stays
// selectable so saving the lesson does not drop it silently. The note says when learners will not see the link.
export type PracticeOption = { value: string; label: string };
const liveText = (c: ChallengeView) => (c.status === "published" && c.published ? "published" : c.status === "archived" ? "archived" : "draft");
export function practiceOptions(challenges: ChallengeView[], current: string): PracticeOption[] {
  const sorted = [...challenges].sort((a, b) => a.trackSlug.localeCompare(b.trackSlug) || a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug));
  const out = sorted.map((c) => ({ value: c.slug, label: `${c.title} (${c.trackSlug}, ${liveText(c)})` }));
  if (current && !challenges.some((c) => c.slug === current)) out.unshift({ value: current, label: `${current} (not found in Labs)` });
  return out;
}
export function practiceNote(challenges: ChallengeView[], current: string): string | null {
  if (!current) return null;
  const c = challenges.find((x) => x.slug === current);
  if (!c) return "This challenge is not in Labs: learners do not see the link.";
  const s = liveText(c);
  if (s === "published") return null;
  return s === "archived" ? "This challenge is archived: learners do not see the link." : "This challenge is a draft: learners see the link once it is published (and its track too).";
}

// SCP-144: /labs lists a challenge only when the challenge AND its track are published (lib/labs/learner.ts catalogView), and a track only when it
// holds a published challenge. Publishing one never publishes the other, so the editor says when learners will not see the work yet.
export function challengeTrackNote(trackStatus: string | null | undefined, trackSlug: string, challengeStatus: string): string | null {
  if (!trackStatus || trackStatus === "published" || challengeStatus === "archived") return null;
  return challengeStatus === "published"
    ? `Learners cannot see this challenge on /labs yet: its track "${trackSlug}" is ${trackStatus === "archived" ? "archived" : "a draft"}. Publish the track on the Labs page.`
    : `Publishing this challenge is not enough: its track "${trackSlug}" is ${trackStatus === "archived" ? "archived" : "a draft"}, so learners see it only once the track is published too.`;
}
export function trackChallengesNote(trackStatus: string, publishedChallenges: number): string | null {
  if (trackStatus === "published") return publishedChallenges === 0 ? "This track is published but has no published challenge, so /labs does not show it yet." : null;
  if (publishedChallenges === 0) return null;
  const n = publishedChallenges === 1 ? "1 published challenge waits" : `${publishedChallenges} published challenges wait`;
  return `${n} for this track: learners see none of them on /labs until you publish the track.`;
}

// Publish always publishes (docs/architecture/labs-publish-with-failing-tests.md). What the last Publish found when it ran the solution
// against the tests: a short mark for lists and a sentence for the editor; null when every test passed (or nothing was recorded).
export function publishCheckText(check: PublishCheck | null | undefined): { mark: string; text: string } | null {
  if (!check) return null;
  if (check.error) return { mark: "⚠ solution not run", text: `Published, but the solution could not be run (${check.error}). Learners may not be able to pass its tests: fix the solution and publish again.` };
  const failed = check.total - check.passed;
  if (failed <= 0) return null;
  const words = `${failed} of ${check.total} ${failed === 1 ? "test fails" : "tests fail"}`;
  const names = check.failing.length ? `: ${check.failing.join(", ")}${failed > check.failing.length ? ", …" : ""}` : "";
  return { mark: `⚠ ${words}`, text: `Published. ${words} with your solution${names}. Learners may not be able to pass ${failed === 1 ? "it" : "them"}: fix the test or the solution and publish again.` };
}

// ---- code rules (python) ----
export type CodeRuleField = "construct" | "name" | "params" | "module";
export const CODE_RULE_TYPES: { type: CodeRule["type"]; label: string; fields: CodeRuleField[] }[] = [
  { type: "uses", label: "The code must use", fields: ["construct"] },
  { type: "avoids", label: "The code must not use", fields: ["construct"] },
  { type: "defines-function", label: "Defines a function", fields: ["name", "params"] },
  { type: "calls", label: "Calls", fields: ["name"] },
  { type: "never-calls", label: "Never calls", fields: ["name"] },
  { type: "never-imports", label: "Never imports", fields: ["module"] },
  { type: "prints-variable", label: "Prints a variable", fields: [] },
];
export const CODE_FIELD_LABEL: Record<CodeRuleField, string> = { construct: "Construct", name: "Name (for example is_even or sum)", params: "Parameters (optional)", module: "Module" };
export type CodeRuleForm = { type: CodeRule["type"] } & Record<CodeRuleField, string>;
const EMPTY_CODE_RULE: CodeRuleForm = { type: "uses", construct: "for", name: "", params: "", module: "" };

export function codeRuleToForm(json: string): CodeRuleForm {
  try {
    const r = JSON.parse(json) as Record<string, unknown>;
    const spec = CODE_RULE_TYPES.find((t) => t.type === r?.type);
    if (!spec) return { ...EMPTY_CODE_RULE };
    const f: CodeRuleForm = { ...EMPTY_CODE_RULE, type: spec.type };
    for (const k of spec.fields) if (r[k] !== undefined && r[k] !== null) f[k] = String(r[k]);
    return f;
  } catch { return { ...EMPTY_CODE_RULE }; }
}
export function codeRuleFormToJson(f: CodeRuleForm): string {
  const spec = CODE_RULE_TYPES.find((t) => t.type === f.type) ?? CODE_RULE_TYPES[0];
  const rule: Record<string, unknown> = { type: spec.type };
  for (const k of spec.fields) {
    const v = f[k].trim();
    if (k === "params") { if (v !== "") rule[k] = /^\d+$/.test(v) ? Number(v) : v; continue; }
    rule[k] = v;
  }
  return JSON.stringify(rule);
}

// ---- fill expected output from the solution ----
// Runs only the tests that have an expected value to copy. A pattern is written by hand, so it is never run or replaced.
export function fillRunChecks(rows: CheckRow[]): PythonCheck[] {
  return rows.flatMap((r) => {
    if (!(r.kind === "call" || ((r.kind === "stdout" || r.kind === "file") && r.compare !== "pattern"))) return [];
    const c = rowToCheck(r);
    return c.ok ? [c.value as PythonCheck] : [];
  });
}
export type FillResult = { rows: CheckRow[]; changed: string[]; same: string[]; skipped: { name: string; reason: string }[] };
// Copies what the solution printed or returned into "expected". A test whose run failed keeps its old value and says why.
export function fillExpected(rows: CheckRow[], results: CheckResult[]): FillResult {
  const out: FillResult = { rows: [], changed: [], same: [], skipped: [] };
  out.rows = rows.map((r, i) => {
    if (r.kind !== "call" && r.kind !== "stdout" && r.kind !== "file") return r;
    const name = r.name.trim() || `Test ${i + 1}`;
    const skip = (reason: string) => { out.skipped.push({ name, reason }); return r; };
    if ((r.kind === "stdout" || r.kind === "file") && r.compare === "pattern") return skip("it uses a pattern, which you write by hand");
    const got = results.find((x) => x.id === r.id.trim());
    if (!got || got.actual === undefined) return skip("it did not run");
    if (got.error && r.kind === "file") return skip(`your solution did not write ${r.path.trim() || "the file"}, or stopped with an error`);
    if (got.error) return skip(`your solution stopped with ${got.actual.slice(got.actual.lastIndexOf("[") + 1).replace(/\]$/, "")}`);
    if (got.actual.length >= MAX_ACTUAL) return skip("the output is too long to copy");
    const expected = r.kind !== "call" && r.compare !== "exact" ? got.actual.replace(/\s+$/, "") : got.actual;
    if (expected === r.expected) { out.same.push(name); return r; }
    out.changed.push(name);
    return { ...r, expected };
  });
  return out;
}
export function fillSummary(f: FillResult): string {
  const parts = [
    f.changed.length ? `Filled: ${f.changed.join(", ")}.` : "",
    f.same.length ? `Already correct: ${f.same.join(", ")}.` : "",
    ...f.skipped.map((s) => `Left ${s.name} as it was: ${s.reason}.`),
  ].filter(Boolean);
  return parts.length ? `${parts.join(" ")}${f.changed.length ? " Check the values, then save." : ""}` : "There is no output or function test to fill.";
}
