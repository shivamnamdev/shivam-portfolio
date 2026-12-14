// lib/labs/schema.ts
// Validators for labs (hand written, owner decision D7: no new packages). Everything returns a typed value or a message; nothing throws on hostile input.
// The shape of a challenge depends on its kind (python, git, linux), so `challengeShape(kind)` builds the field checks for one kind.
import { parsePattern } from "./outputPattern";
import { arrayOf, bool, int, objectOf, oneOf, optional, slug, str, type Check } from "../adminApi/validate";
import { badRequest, type FieldErrors } from "../adminApi/envelope";
import {
  CODE_CONSTRUCTS, DIFFICULTIES, LAB_KINDS, LIMITS, type ChallengeBody, type Check as LabCheck, type FsNode, type GitRepoState, type LabKind, type LinuxStarter, type Track,
} from "./types";
import { lookup } from "./evaluate";
import { fileNameProblem, filesProblem } from "./files";

const ok = <T,>(value: T) => ({ ok: true as const, value });
const no = (message: string) => ({ ok: false as const, message });
type Shape = Record<string, Check<unknown>>;

// Free text that keeps its spacing (code, statements): bounded, no NUL.
const text = (max: number, min = 0): Check<string> => (v) => {
  if (typeof v !== "string") return no("must be text");
  if (v.length < min) return no("is required");
  if (v.length > max) return no(`must be at most ${max} characters`);
  if (v.includes("\u0000")) return no("must not contain a NUL character");
  return ok(v);
};
const oneLine = (max: number): Check<string> => (v) => {
  const s = str({ max })(v);
  if (!s.ok) return s;
  return /[\u0000-\u001f\u007f]/.test(s.value) ? no("must be one line") : s;
};
const id: Check<string> = str({ max: 40, pattern: /^[a-z0-9][a-z0-9_-]*$/ });

// A value that can be one of several shapes, told apart by `key` (for example `kind` on a check, `type` on a rule).
const tagged = (key: string, variants: Record<string, Shape>): Check<unknown> => (v) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return no("must be an object");
  const which = oneOf(...Object.keys(variants))((v as Record<string, unknown>)[key]);
  if (!which.ok) return no(`${key} ${which.message}`);
  return objectOf({ [key]: oneOf(which.value), ...variants[which.value] })(v);
};

// ---- paths and rules ----
const pathText: Check<string> = str({ max: 300, pattern: /^[^\u0000-\u001f\u007f]+$/ });
const fileText = text(LIMITS.fileText);
const fileMap: Check<Record<string, string>> = (v) => { const p = filesProblem(v); return p ? no(p) : ok(v as Record<string, string>); };
const fileName: Check<string> = (v) => { if (typeof v !== "string") return no("must be text"); const p = fileNameProblem(v); return p ? no(p) : ok(v); };
const modeText: Check<string> = str({ max: 4, pattern: /^[0-7]{3,4}$/ });
const branchName: Check<string> = str({ max: 100, pattern: /^[A-Za-z0-9][A-Za-z0-9._/-]*$/ });
const minMax = { min: optional(int({ min: 0, max: 1000 })), max: optional(int({ min: 0, max: 1000 })) };

export const gitRule: Check<unknown> = tagged("type", {
  "branch-exists": { name: branchName }, "branch-absent": { name: branchName }, "head-on": { branch: branchName },
  "commit-count": { branch: branchName, ...minMax },
  "file-equals": { path: pathText, text: fileText }, "file-contains": { path: pathText, text: text(LIMITS.fileText, 1) },
  "last-commit-message-contains": { branch: branchName, text: text(200, 1) }, merged: { branch: branchName, into: branchName },
  "commit-message-contains": { branch: branchName, text: text(200, 1) }, "file-exists": { path: pathText },
});
export const fsRule: Check<unknown> = tagged("type", {
  exists: { path: pathText }, absent: { path: pathText }, "is-dir": { path: pathText },
  "file-equals": { path: pathText, text: fileText }, "file-contains": { path: pathText, text: text(LIMITS.fileText, 1) }, mode: { path: pathText, mode: modeText },
});

// ---- starting states ----
const fsNode = (): Check<FsNode> => {
  let count = 0;
  const walk = (v: unknown, depth: number): string | null => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return "must be an object";
    if (depth > LIMITS.depth) return `is nested deeper than ${LIMITS.depth} folders`;
    if (++count > LIMITS.nodes) return `has more than ${LIMITS.nodes} files and folders`;
    const o = v as Record<string, unknown>;
    const extra = Object.keys(o).filter((k) => k !== "mode" && k !== "dir" && k !== "file");
    if (extra.length) return `${extra[0]} is not a known field`;
    if (depth === 0 && !("dir" in o)) return "the top of the tree must be a folder (dir)";
    if (o.mode !== undefined && !modeText(o.mode).ok) return "has an invalid mode";
    if ("dir" in o === "file" in o) return "must be a folder (dir) or a file (file)";
    if ("file" in o) { const t = fileText(o.file); return t.ok ? null : `file ${t.message}`; }
    const dir = o.dir;
    if (!dir || typeof dir !== "object" || Array.isArray(dir)) return "dir must be an object";
    for (const [name, child] of Object.entries(dir as Record<string, unknown>)) {
      if (!name || name === "." || name === ".." || /[/\u0000]/.test(name) || name.length > 100) return `has an invalid name "${name.slice(0, 20)}"`;
      const r = walk(child, depth + 1);
      if (r) return `${name}: ${r}`;
    }
    return null;
  };
  return (v) => { count = 0; const r = walk(v, 0); return r ? no(r) : ok(v as FsNode); };
};

const gitRepo: Check<GitRepoState> = (v) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return no("must be an object");
  const r = objectOf({
    commits: arrayOf(objectOf({ id: id, message: oneLine(200), parents: arrayOf(id, { max: 2 }) }), { max: LIMITS.commits }),
    branches: (b: unknown) => {
      if (!b || typeof b !== "object" || Array.isArray(b)) return no("must be an object");
      const entries = Object.entries(b as Record<string, unknown>);
      if (entries.length > 50) return no("has too many branches");
      for (const [name, tip] of entries) { if (!branchName(name).ok) return no(`has an invalid branch name`); if (!id(tip).ok) return no(`${name} must point to a commit id`); }
      return ok(b as Record<string, string>);
    },
    head: (h: unknown) => {
      if (!h || typeof h !== "object" || Array.isArray(h)) return no("must be { branch } or { detached }");
      const o = h as Record<string, unknown>;
      const keys = Object.keys(o);
      if (keys.length === 1 && keys[0] === "branch") return branchName(o.branch).ok ? ok(h) : no("branch is not a valid branch name");
      if (keys.length === 1 && keys[0] === "detached") return id(o.detached).ok ? ok(h) : no("detached must be a commit id");
      return no("must be { branch } or { detached }");
    },
    files: (f: unknown) => {
      if (!f || typeof f !== "object" || Array.isArray(f)) return no("must be an object");
      const entries = Object.entries(f as Record<string, unknown>);
      if (entries.length > 100) return no("has too many files");
      for (const [p, t] of entries) { if (!pathText(p).ok) return no("has an invalid path"); const tt = fileText(t); if (!tt.ok) return no(`${p} ${tt.message}`); }
      return ok(f as Record<string, string>);
    },
    initialized: optional((x: unknown) => (x === false ? ok(false) : no("can only be false (an empty folder before git init)"))),
  })(v);
  if (!r.ok) return r;
  const repo = r.value as unknown as GitRepoState;
  const ids = new Set(repo.commits.map((c) => c.id));
  if (ids.size !== repo.commits.length) return no("commit ids must be unique");
  for (const c of repo.commits) for (const p of c.parents) if (!ids.has(p)) return no(`commit ${c.id} has an unknown parent ${p}`);
  for (const [name, tip] of Object.entries(repo.branches)) if (!ids.has(tip)) return no(`branch ${name} points to an unknown commit`);
  const head = repo.head as Record<string, unknown>;
  const unborn = repo.commits.length === 0;   // no commits yet: no branches, and HEAD names the branch the first commit will make
  if (unborn && Object.keys(repo.branches).length) return no("a repository with no commits cannot have branches");
  if (repo.initialized === false && !unborn) return no("an empty folder before git init cannot have commits");
  if (typeof head.branch === "string") { if (!unborn && !(head.branch in repo.branches)) return no("head points to a branch that does not exist"); }
  else if (unborn) return no("a repository with no commits must have head { branch }");
  else if (typeof head.detached === "string") { if (!ids.has(head.detached)) return no("head points to an unknown commit"); }
  else return no("head must be { branch } or { detached }");
  return ok(repo);
};

// ---- code rules (python) ----
const identifier = str({ max: 60, pattern: /^[A-Za-z_][A-Za-z0-9_]*$/ });
const construct = { construct: oneOf(...CODE_CONSTRUCTS) };
export const codeRule: Check<unknown> = tagged("type", {
  uses: construct, avoids: construct, "defines-function": { name: identifier, params: optional(int({ min: 0, max: 10 })) },
  calls: { name: identifier }, "never-calls": { name: identifier }, "never-imports": { module: identifier }, "prints-variable": {},
});

// ---- checks ----
const checkBase = { id, name: oneLine(80), visibility: oneOf("sample", "hidden") };
const CHECK_KINDS: Record<LabKind, string[]> = { python: ["stdout", "call", "file", "code"], git: ["git-state", "used-command"], linux: ["fs-state", "used-command"] };
const labCheck: Check<LabCheck> = tagged("kind", {
  stdout: { ...checkBase, stdin: optional(text(LIMITS.stdin)), expected: text(LIMITS.expected), compare: oneOf("exact", "trim", "ignore-case", "pattern"), files: optional(fileMap) },
  file: { ...checkBase, stdin: optional(text(LIMITS.stdin)), path: fileName, expected: text(LIMITS.expected), compare: oneOf("exact", "trim", "ignore-case", "pattern"), files: optional(fileMap) },
  call: { ...checkBase, setup: optional(text(LIMITS.code)), call: text(LIMITS.call, 1), expected: text(LIMITS.expected), files: optional(fileMap) },
  code: { ...checkBase, rule: codeRule },
  "git-state": { ...checkBase, rule: gitRule },
  "fs-state": { ...checkBase, rule: fsRule },
  "used-command": { ...checkBase, command: str({ max: 40, pattern: /^[A-Za-z0-9._-]+$/ }), mustUse: bool },
}) as Check<LabCheck>;

const commands = arrayOf(oneLine(LIMITS.command), { min: 1, max: LIMITS.commands });

// The field checks for one kind. `partial` makes every field optional (for updates).
export function challengeShape(kind: LabKind, partial = false): Shape {
  const starter: Shape = kind === "python" ? { code: text(LIMITS.code), stdinSample: optional(text(LIMITS.stdin)), files: optional(fileMap) }
    : kind === "git" ? { repo: gitRepo } : { tree: fsNode(), cwd: pathText };
  const solution: Shape = kind === "python" ? { code: text(LIMITS.code, 1), explanationMd: optional(text(LIMITS.explanation)) }
    : { commands, explanationMd: optional(text(LIMITS.explanation)) };
  const all: Shape = {
    title: oneLine(LIMITS.title), difficulty: oneOf(...DIFFICULTIES), tags: arrayOf(str({ max: LIMITS.tagLength, pattern: /^[a-z0-9][a-z0-9 _+-]*$/ }), { max: LIMITS.tags }),
    points: int({ min: 1, max: LIMITS.points }), order: int({ min: 0, max: 100_000 }), open: bool,
    statementMd: text(LIMITS.statement, 1), constraintsMd: optional(text(LIMITS.constraints)),
    starter: objectOf(starter) as Check<unknown>, checks: arrayOf(labCheck, { min: 1, max: LIMITS.checks }),
    hints: arrayOf(text(LIMITS.hint, 1), { max: LIMITS.hints }), solution: objectOf(solution) as Check<unknown>,
    timeLimitMs: optional(int({ min: 100, max: LIMITS.timeLimitMs })),
  };
  if (!partial) return all;
  return Object.fromEntries(Object.entries(all).map(([k, c]) => [k, optional(c)]));
}

export const CHALLENGE_DEFAULTS = { tags: [] as string[], points: 10, order: 0, open: false, hints: [] as string[] };

// Rules that look at several fields. Returns problems by field name; empty when the challenge is consistent.
export function challengeProblems(kind: LabKind, b: Partial<ChallengeBody>): FieldErrors {
  const f: FieldErrors = {};
  if (b.checks) {
    const ids = new Set<string>();
    for (const c of b.checks) {
      if (ids.has(c.id)) { f.checks = `check id "${c.id}" is used twice`; break; }
      ids.add(c.id);
      if (!CHECK_KINDS[kind].includes(c.kind)) { f.checks = `a ${kind} challenge cannot use a "${c.kind}" check (allowed: ${CHECK_KINDS[kind].join(", ")})`; break; }
    }
    for (const c of b.checks) {
      if (f.checks || (c.kind !== "stdout" && c.kind !== "file") || c.compare !== "pattern") continue;
      const p = parsePattern(c.expected);
      if (!p.ok) f.checks = `test "${c.name}": ${p.message}`;
    }
    const rules = b.checks.filter((c) => c.kind === "code");
    if (!f.checks && rules.some((c) => c.visibility !== "sample")) f.checks = "a code rule must be a sample, so learners see it before they submit";
    if (!f.checks && rules.length && rules.length === b.checks.length) f.checks = "add an output or function test beside the code rules";
    if (!f.checks && b.checks.length && !b.checks.some((c) => c.visibility === "sample")) f.checks = "at least one check must be a sample, so learners can try before submitting";
  }
  if (kind === "linux" && b.starter && "tree" in b.starter) {
    const s = b.starter as LinuxStarter;
    const n = s.cwd.startsWith("/") ? lookup(s.tree, s.cwd) : null;
    if (!n || !("dir" in n)) f.starter = `the starting folder ${s.cwd} must be a folder in the starting tree`;
  }
  return f;
}
export function assertChallenge(kind: LabKind, b: Partial<ChallengeBody>): void {
  const f = challengeProblems(kind, b);
  if (Object.keys(f).length) throw badRequest("Some fields are not valid", f);
}

// ---- tracks ----
export const trackShape = (partial = false): Shape => {
  const all: Shape = { title: oneLine(LIMITS.title), description: optional(text(LIMITS.trackDescription)), courseSlug: optional(slug), order: optional(int({ min: 0, max: 100_000 })) };
  return partial ? Object.fromEntries(Object.entries(all).map(([k, c]) => [k, optional(c)])) : all;
};
export const trackCreateShape: Shape = { slug, kind: oneOf(...LAB_KINDS), ...trackShape() };
export const TRACK_DEFAULTS = { description: "", order: 0 };
export type TrackDoc = Track;
