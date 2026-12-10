// lib/labs/evaluate.ts
// Pure judges for lab checks (docs/architecture/open-labs.md section 4). The simulators (git in L4, linux in L5) and the Python runner produce a
// state or an output; these functions only decide pass or fail. No database, no network, nothing here runs learner code.
import { matchPattern } from "./outputPattern";
import type { CheckResult, CompareMode, FsNode, FsRule, GitRepoState, GitRule, UsedCommandCheck } from "./types";

export type Verdict = { pass: boolean; detail: string };

// ---- text output (Python stdout) ----
const lf = (s: string) => s.replace(/\r\n?/g, "\n");
const trimEnds = (s: string) => lf(s).split("\n").map((l) => l.replace(/[ \t]+$/, "")).join("\n").trim();

export function compareOutput(actual: string, expected: string, mode: CompareMode): boolean {
  if (mode === "pattern") return matchPattern(actual, expected);
  if (mode === "exact") return lf(actual) === lf(expected);
  if (mode === "trim") return trimEnds(actual) === trimEnds(expected);
  return trimEnds(actual).toLowerCase() === trimEnds(expected).toLowerCase();
}

// ---- Linux file tree ----
function parts(path: string): string[] | null {
  if (!path.startsWith("/")) return null;
  const out: string[] = [];
  for (const p of path.split("/")) {
    if (!p || p === ".") continue;
    if (p === "..") { out.pop(); continue; }
    out.push(p);
  }
  return out;
}
export function lookup(tree: FsNode, path: string): FsNode | null {
  const segs = parts(path);
  if (!segs) return null;
  let node: FsNode = tree;
  for (const s of segs) {
    if (!("dir" in node) || !Object.prototype.hasOwnProperty.call(node.dir, s)) return null;
    node = node.dir[s];
  }
  return node;
}

export function evalFsRule(tree: FsNode, rule: FsRule): Verdict {
  const node = lookup(tree, rule.path);
  switch (rule.type) {
    case "exists": return node ? { pass: true, detail: `${rule.path} exists` } : { pass: false, detail: `${rule.path} does not exist` };
    case "absent": return node ? { pass: false, detail: `${rule.path} should not exist` } : { pass: true, detail: `${rule.path} is gone` };
    case "is-dir": return node && "dir" in node ? { pass: true, detail: `${rule.path} is a folder` } : { pass: false, detail: `${rule.path} is not a folder` };
    case "file-equals":
      if (!node || !("file" in node)) return { pass: false, detail: `${rule.path} is not a file` };
      return lf(node.file).replace(/\n$/, "") === lf(rule.text).replace(/\n$/, "") ? { pass: true, detail: "content matches" } : { pass: false, detail: `${rule.path} has different content` };
    case "file-contains":
      if (!node || !("file" in node)) return { pass: false, detail: `${rule.path} is not a file` };
      return node.file.includes(rule.text) ? { pass: true, detail: "text found" } : { pass: false, detail: `${rule.path} does not contain the expected text` };
    case "mode":
      if (!node) return { pass: false, detail: `${rule.path} does not exist` };
      return (node.mode ?? ("dir" in node ? "755" : "644")) === rule.mode ? { pass: true, detail: `mode is ${rule.mode}` } : { pass: false, detail: `${rule.path} has a different mode` };
  }
}

// ---- Git repository ----
const byId = (s: GitRepoState) => new Map(s.commits.map((c) => [c.id, c]));
// Every commit reachable from a tip, the tip included.
function ancestors(s: GitRepoState, tip: string | undefined): Set<string> {
  const seen = new Set<string>();
  if (!tip) return seen;
  const map = byId(s);
  const stack = [tip];
  while (stack.length) {
    const id = stack.pop() as string;
    if (seen.has(id) || !map.has(id)) continue;
    seen.add(id);
    for (const p of (map.get(id) as { parents: string[] }).parents) stack.push(p);
  }
  return seen;
}
const has = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function evalGitRule(state: GitRepoState, rule: GitRule): Verdict {
  const tip = (name: string) => (has(state.branches, name) ? state.branches[name] : undefined);
  switch (rule.type) {
    case "branch-exists": return has(state.branches, rule.name) ? { pass: true, detail: `branch ${rule.name} exists` } : { pass: false, detail: `branch ${rule.name} does not exist` };
    case "branch-absent": return has(state.branches, rule.name) ? { pass: false, detail: `branch ${rule.name} should be deleted` } : { pass: true, detail: `branch ${rule.name} is gone` };
    case "head-on": return "branch" in state.head && state.head.branch === rule.branch ? { pass: true, detail: `on ${rule.branch}` } : { pass: false, detail: `not on branch ${rule.branch}` };
    case "commit-count": {
      if (!tip(rule.branch)) return { pass: false, detail: `branch ${rule.branch} does not exist` };
      const n = ancestors(state, tip(rule.branch)).size;
      const low = rule.min === undefined || n >= rule.min;
      const high = rule.max === undefined || n <= rule.max;
      return low && high ? { pass: true, detail: `${n} commits` } : { pass: false, detail: `${rule.branch} has ${n} commits, which is not what the task asks` };
    }
    case "file-equals": {
      const t = has(state.files, rule.path) ? state.files[rule.path] : undefined;
      return t !== undefined && lf(t).replace(/\n$/, "") === lf(rule.text).replace(/\n$/, "") ? { pass: true, detail: "content matches" } : { pass: false, detail: `${rule.path} is missing or different` };
    }
    case "file-contains": {
      const t = has(state.files, rule.path) ? state.files[rule.path] : undefined;
      return t !== undefined && t.includes(rule.text) ? { pass: true, detail: "text found" } : { pass: false, detail: `${rule.path} is missing or does not contain the expected text` };
    }
    case "last-commit-message-contains": {
      const t = tip(rule.branch);
      const c = t ? byId(state).get(t) : undefined;
      return c && c.message.toLowerCase().includes(rule.text.toLowerCase()) ? { pass: true, detail: "message found" } : { pass: false, detail: `the last commit on ${rule.branch} does not have the expected message` };
    }
    case "commit-message-contains": {
      const t = tip(rule.branch);
      if (!t) return { pass: false, detail: `branch ${rule.branch} has no commits` };
      const want = rule.text.toLowerCase();
      const map = byId(state);
      const hit = [...ancestors(state, t)].some((id) => map.get(id)?.message.toLowerCase().includes(want));
      return hit ? { pass: true, detail: "message found" } : { pass: false, detail: `no commit on ${rule.branch} has the expected message` };
    }
    case "file-exists": return has(state.files, rule.path) ? { pass: true, detail: `${rule.path} exists` } : { pass: false, detail: `${rule.path} does not exist` };
    case "merged": {
      const a = tip(rule.branch), b = tip(rule.into);
      if (!a || !b) return { pass: false, detail: "a branch of this check does not exist" };
      return ancestors(state, b).has(a) ? { pass: true, detail: `${rule.branch} is merged into ${rule.into}` } : { pass: false, detail: `${rule.branch} is not merged into ${rule.into}` };
    }
  }
}

// ---- commands used (git and linux) ----
// The command words of a log: the first word of each command, also after |, ; or &&.
export function commandWords(log: string[]): string[] {
  const words: string[] = [];
  for (const line of log) for (const part of line.split(/\|\||&&|[|;]/)) { const w = part.trim().split(/\s+/)[0]; if (w) words.push(w); }
  return words;
}
// The git subcommands of a log ("git merge x" gives "merge"), so a check can name "git-merge" (one word, as the check id rules allow).
export function gitSubcommands(log: string[]): string[] {
  const subs: string[] = [];
  for (const line of log) for (const part of line.split(/\|\||&&|[|;]/)) { const w = part.trim().split(/\s+/); if (w[0] === "git" && w[1] && !w[1].startsWith("-")) subs.push(w[1]); }
  return subs;
}
export function evalUsedCommand(log: string[], check: Pick<UsedCommandCheck, "command" | "mustUse">): Verdict {
  const used = check.command.startsWith("git-") ? gitSubcommands(log).includes(check.command.slice(4)) : commandWords(log).includes(check.command);
  if (check.mustUse) return used ? { pass: true, detail: `${check.command} used` } : { pass: false, detail: `the task asks you to use ${check.command}` };
  return used ? { pass: false, detail: `the task asks you not to use ${check.command}` } : { pass: true, detail: `${check.command} not used` };
}

// ---- scoring ----
export function scoreResults(results: Pick<CheckResult, "pass">[], points: number): { passed: number; total: number; score: number; allPassed: boolean } {
  const total = results.length;
  const passed = results.filter((r) => r.pass).length;
  return { passed, total, score: total ? Math.floor((points * passed) / total) : 0, allPassed: total > 0 && passed === total };
}

// The score of a submission. A failed code rule blocks the points (docs/architecture/labs-flexible-tests-and-code-rules.md section 3).
export function scoreChecks(checks: { kind: string }[], results: Pick<CheckResult, "pass">[], points: number) {
  const s = scoreResults(results, points);
  return checks.some((c, i) => c.kind === "code" && !results[i]?.pass) ? { ...s, score: 0 } : s;
}
