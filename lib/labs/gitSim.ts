// lib/labs/gitSim.ts
// A small, pure Git simulator for Open Labs (slice L4, docs/architecture/open-labs.md section 16). The same code runs the learner's terminal in the
// browser and replays the learner's command log on the server for Submit, so commit ids are deterministic (a hash of the content, never random).
// It works on the L1 model (lib/labs/types.ts GitRepoState) and keeps, per commit, a snapshot of the files, plus the index and the working tree.
// Nothing here runs a real shell or a real git: every command is parsed and applied to plain objects.
import { LIMITS, type GitRepoState } from "./types";

type Files = Record<string, string>;
type SimCommit = { id: string; message: string; parents: string[]; tree: Files };
export type GitSim = { commits: SimCommit[]; branches: Record<string, string>; head: { branch: string } | { detached: string }; index: Files; work: Files; initialized: boolean };
export type GitStep = { sim: GitSim; output: string; ok: boolean };

export const MAX_FILES = 100;
export const MAX_LOG = 200;   // commands a learner may send with one Submit (the author's solution keeps LIMITS.commands)
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const copy = (f: Files): Files => ({ ...f });
const sameFiles = (a: Files, b: Files) => { const ka = Object.keys(a), kb = Object.keys(b); return ka.length === kb.length && ka.every((k) => has(b, k) && a[k] === b[k]); };
const BRANCH = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/;
const PATH = /^[^\u0000-\u001f\u007f\s/][^\u0000-\u001f\u007f]{0,299}$/;

// ---- start and finish ----
// Every starting commit gets the starting files as its snapshot (the start state is written as one set of files); index and working tree match HEAD.
export function startGit(repo: GitRepoState): GitSim {
  return {
    commits: repo.commits.map((c) => ({ id: c.id, message: c.message, parents: [...c.parents], tree: copy(repo.files) })),
    branches: { ...repo.branches }, head: { ...repo.head } as GitSim["head"],
    // a repository with no commits yet starts with nothing staged: its files are untracked, as after `git init` in a folder with files
    index: repo.commits.length ? copy(repo.files) : {}, work: copy(repo.files), initialized: repo.initialized !== false,
  };
}
export function repoState(sim: GitSim): GitRepoState {
  return {
    commits: sim.commits.map((c) => ({ id: c.id, message: c.message, parents: [...c.parents] })), branches: { ...sim.branches }, head: { ...sim.head } as GitRepoState["head"], files: copy(sim.work),
    ...(sim.initialized ? {} : { initialized: false as const }),
  };
}

// ---- small helpers ----
const commitOf = (sim: GitSim, id: string | undefined) => (id ? sim.commits.find((c) => c.id === id) : undefined);
const headId = (sim: GitSim) => ("branch" in sim.head ? sim.branches[sim.head.branch] : sim.head.detached);
const headTree = (sim: GitSim): Files => commitOf(sim, headId(sim))?.tree ?? {};
const headName = (sim: GitSim) => ("branch" in sim.head ? sim.head.branch : `(HEAD detached at ${sim.head.detached})`);

function ancestors(sim: GitSim, tip: string | undefined): Set<string> {
  const seen = new Set<string>();
  const stack = tip ? [tip] : [];
  while (stack.length) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    const c = commitOf(sim, id);
    if (!c) continue;
    seen.add(id);
    stack.push(...c.parents);
  }
  return seen;
}

// FNV-1a, 32 bits twice: a short hex id that is the same in every browser and on the server.
function hashId(text: string, taken: (id: string) => boolean): string {
  const fnv = (seed: number) => { let h = seed >>> 0; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
  const base = (fnv(0x811c9dc5) + fnv(0x01000193)).slice(0, 7);
  let id = base, n = 1;
  while (taken(id)) id = `${base}${n++}`;
  return id;
}
const sortedJson = (f: Files) => JSON.stringify(Object.keys(f).sort().map((k) => [k, f[k]]));

// A commit, a branch or HEAD, with ~n (first parent n times) or ^ (first parent once).
function resolve(sim: GitSim, ref: string): string | undefined {
  const m = /^(.+?)((?:~\d*|\^)*)$/.exec(ref);
  if (!m) return undefined;
  const base = m[1];
  let id = base === "HEAD" ? headId(sim) : has(sim.branches, base) ? sim.branches[base] : commitOf(sim, base)?.id ?? sim.commits.find((c) => base.length >= 4 && c.id.startsWith(base))?.id;
  for (const step of m[2].match(/~\d*|\^/g) ?? []) {
    const n = step === "^" ? 1 : step === "~" ? 1 : Number(step.slice(1));
    for (let i = 0; i < n && id; i++) id = commitOf(sim, id)?.parents[0];
  }
  return id;
}

// Shell words, with single and double quotes, and the > or >> redirect as its own word.
export function words(line: string): string[] | null {
  const out: string[] = [];
  let cur = "", quote: string | null = null, any = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) { if (ch === quote) quote = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; any = true; continue; }
    if (ch === ">") { if (any) { out.push(cur); cur = ""; any = false; } if (line[i + 1] === ">") { out.push(">>"); i++; } else out.push(">"); continue; }
    if (/\s/.test(ch)) { if (any) { out.push(cur); cur = ""; any = false; } continue; }
    cur += ch; any = true;
  }
  if (quote) return null;
  if (any) out.push(cur);
  return out;
}

const fail = (sim: GitSim, output: string): GitStep => ({ sim, output, ok: false });
const done = (sim: GitSim, output = ""): GitStep => ({ sim, output, ok: true });
const cleanMessage = (m: string) => m.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 200);

function dirtyPaths(sim: GitSim): string[] {
  const h = headTree(sim);
  const all = new Set([...Object.keys(h), ...Object.keys(sim.index), ...Object.keys(sim.work)]);
  return [...all].filter((p) => h[p] !== sim.index[p] || sim.index[p] !== sim.work[p]).sort();
}

function newCommit(sim: GitSim, message: string, parents: string[], tree: Files): GitSim {
  const id = hashId(`${parents.join(",")}|${message}|${sortedJson(tree)}|${sim.commits.length}`, (x) => !!commitOf(sim, x));
  const commits = [...sim.commits, { id, message, parents, tree: copy(tree) }];
  const next = { ...sim, commits };
  if ("branch" in sim.head) next.branches = { ...sim.branches, [sim.head.branch]: id };
  else next.head = { detached: id };
  return next;
}

// Move HEAD to a branch or a commit, carrying uncommitted changes when they do not clash (like git switch).
function moveTo(sim: GitSim, head: GitSim["head"], target: string): GitStep | GitSim {
  const from = headTree(sim), to = commitOf(sim, target)?.tree ?? {};
  const dirty = dirtyPaths(sim);
  const clash = dirty.filter((p) => from[p] !== to[p]);
  if (clash.length) return fail(sim, `error: Your local changes to the following files would be overwritten by checkout:\n\t${clash.join("\n\t")}\nPlease commit your changes or stash them before you switch branches.\nAborting`);
  const work = copy(to), index = copy(to);
  for (const p of dirty) {
    if (has(sim.work, p)) work[p] = sim.work[p]; else delete work[p];
    if (has(sim.index, p)) index[p] = sim.index[p]; else delete index[p];
  }
  return { ...sim, head, work, index };
}

// ---- git subcommands ----
function status(sim: GitSim): string {
  const h = headTree(sim);
  const lines = ["branch" in sim.head ? `On branch ${sim.head.branch}` : `HEAD detached at ${sim.head.detached}`];
  if (!headId(sim)) lines.push("", "No commits yet", "");
  const staged: string[] = [], unstaged: string[] = [], untracked: string[] = [];
  for (const p of [...new Set([...Object.keys(h), ...Object.keys(sim.index)])].sort()) {
    if (h[p] === sim.index[p]) continue;
    staged.push(`\t${!has(h, p) ? "new file" : !has(sim.index, p) ? "deleted" : "modified"}:   ${p}`);
  }
  for (const p of [...new Set([...Object.keys(sim.index), ...Object.keys(sim.work)])].sort()) {
    if (!has(sim.index, p)) { untracked.push(`\t${p}`); continue; }
    if (sim.index[p] !== sim.work[p]) unstaged.push(`\t${has(sim.work, p) ? "modified" : "deleted"}:   ${p}`);
  }
  if (staged.length) lines.push("Changes to be committed:", ...staged);
  if (unstaged.length) lines.push("Changes not staged for commit:", ...unstaged);
  if (untracked.length) lines.push("Untracked files:", ...untracked);
  if (!staged.length && !unstaged.length && !untracked.length) lines.push("nothing to commit, working tree clean");
  return lines.join("\n");
}

function add(sim: GitSim, args: string[]): GitStep {
  if (!args.length) return fail(sim, "Nothing specified, nothing added.\nhint: Maybe you wanted to say 'git add .'?");
  if (args.some((a) => a === "." || a === "-A" || a === "--all")) return done({ ...sim, index: copy(sim.work) });
  const index = copy(sim.index);
  for (const p of args) {
    if (has(sim.work, p)) index[p] = sim.work[p];
    else if (has(index, p)) delete index[p];
    else return fail(sim, `fatal: pathspec '${p}' did not match any files`);
  }
  return done({ ...sim, index });
}

function commit(sim: GitSim, args: string[]): GitStep {
  let message: string | undefined, all = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "-m" || a === "--message") { message = args[++i]; continue; }
    if (a === "-a" || a === "--all") { all = true; continue; }
    if (a === "-am") { all = true; message = args[++i]; continue; }
    return fail(sim, `error: unknown option '${a}' (this lab supports git commit -m "message" and -am)`);
  }
  if (message === undefined || !cleanMessage(message)) return fail(sim, 'Aborting commit due to empty commit message.\nhint: use git commit -m "your message"');
  let s = sim;
  if (all) { const index = copy(sim.index); for (const p of Object.keys(index)) { if (has(sim.work, p)) index[p] = sim.work[p]; else delete index[p]; } s = { ...sim, index }; }
  if (sameFiles(s.index, headTree(s))) return fail(s, `On branch ${headName(s)}\nnothing to commit, working tree clean`);
  const parent = headId(s);
  const changed = [...new Set([...Object.keys(s.index), ...Object.keys(headTree(s))])].filter((p) => s.index[p] !== headTree(s)[p]).length;
  const next = newCommit(s, cleanMessage(message), parent ? [parent] : [], s.index);
  return done(next, `[${headName(next)} ${headId(next)}] ${cleanMessage(message)}\n ${changed} file${changed === 1 ? "" : "s"} changed`);
}

function log(sim: GitSim, args: string[]): GitStep {
  const oneline = args.includes("--oneline");
  const ref = args.find((a) => !a.startsWith("-"));
  const tip = ref ? resolve(sim, ref) : headId(sim);
  if (!tip && !ref) return fail(sim, `fatal: your current branch '${headName(sim)}' does not have any commits yet`);
  if (!tip) return fail(sim, `fatal: ambiguous argument '${ref}': unknown revision`);
  const reach = ancestors(sim, tip);
  const decor = (id: string) => {
    const names = Object.entries(sim.branches).filter(([, t]) => t === id).map(([b]) => ("branch" in sim.head && sim.head.branch === b ? `HEAD -> ${b}` : b));
    if ("detached" in sim.head && sim.head.detached === id) names.unshift("HEAD");
    return names.length ? ` (${names.join(", ")})` : "";
  };
  const list = sim.commits.filter((c) => reach.has(c.id)).reverse();
  return done(sim, list.map((c) => (oneline ? `${c.id}${decor(c.id)} ${c.message}` : `commit ${c.id}${decor(c.id)}${c.parents.length > 1 ? `\nMerge: ${c.parents.join(" ")}` : ""}\n\n    ${c.message}`)).join(oneline ? "\n" : "\n\n"));
}

function branch(sim: GitSim, args: string[]): GitStep {
  if (!args.length || args[0] === "--list" || args[0] === "-a") {
    return done(sim, Object.keys(sim.branches).sort().map((b) => ("branch" in sim.head && sim.head.branch === b ? `* ${b}` : `  ${b}`)).join("\n"));
  }
  if (args[0] === "-d" || args[0] === "-D") {
    const name = args[1];
    if (!name || !has(sim.branches, name)) return fail(sim, `error: branch '${name ?? ""}' not found.`);
    if ("branch" in sim.head && sim.head.branch === name) return fail(sim, `error: Cannot delete branch '${name}' checked out`);
    if (args[0] === "-d" && !ancestors(sim, headId(sim)).has(sim.branches[name])) return fail(sim, `error: The branch '${name}' is not fully merged.\nIf you are sure you want to delete it, run 'git branch -D ${name}'.`);
    const branches = { ...sim.branches };
    const was = branches[name];
    delete branches[name];
    return done({ ...sim, branches }, `Deleted branch ${name} (was ${was}).`);
  }
  if (args[0] === "-m" || args[0] === "-M") {
    const [from, to] = args.length >= 3 ? [args[1], args[2]] : ["branch" in sim.head ? sim.head.branch : "", args[1]];
    if (!from || !has(sim.branches, from)) return fail(sim, `error: no branch named '${from}'`);
    if (!to || !BRANCH.test(to)) return fail(sim, `fatal: '${to ?? ""}' is not a valid branch name`);
    if (has(sim.branches, to) && args[0] === "-m") return fail(sim, `fatal: a branch named '${to}' already exists`);
    const branches: Record<string, string> = {};
    for (const [b, t] of Object.entries(sim.branches)) if (b !== from) branches[b] = t;
    branches[to] = sim.branches[from];
    const head = "branch" in sim.head && sim.head.branch === from ? { branch: to } : sim.head;
    return done({ ...sim, branches, head });
  }
  if (args[0].startsWith("-")) return fail(sim, `error: unknown option '${args[0]}'`);
  return createBranch(sim, args[0], args[1]);
}

function createBranch(sim: GitSim, name: string, start?: string): GitStep {
  if (!BRANCH.test(name) || name.includes("..") || name.endsWith("/") || name.endsWith(".lock")) return fail(sim, `fatal: '${name}' is not a valid branch name`);
  if (has(sim.branches, name)) return fail(sim, `fatal: a branch named '${name}' already exists`);
  if (Object.keys(sim.branches).length >= 50) return fail(sim, "fatal: this lab allows at most 50 branches");
  const at = start ? resolve(sim, start) : headId(sim);
  if (!at) return fail(sim, `fatal: not a valid object name: '${start ?? "HEAD"}'`);
  return done({ ...sim, branches: { ...sim.branches, [name]: at } });
}

function switchTo(sim: GitSim, target: string): GitStep {
  if (has(sim.branches, target)) {
    if ("branch" in sim.head && sim.head.branch === target) return done(sim, `Already on '${target}'`);
    const r = moveTo(sim, { branch: target }, sim.branches[target]);
    return "output" in r ? r : done(r, `Switched to branch '${target}'`);
  }
  const id = resolve(sim, target);
  if (!id) return fail(sim, `error: pathspec '${target}' did not match any file(s) known to git`);
  const r = moveTo(sim, { detached: id }, id);
  return "output" in r ? r : done(r, `Note: switching to '${target}'.\n\nYou are in 'detached HEAD' state.\nHEAD is now at ${id}`);
}

function checkoutLike(sim: GitSim, args: string[], createFlags: string[]): GitStep {
  if (!args.length) return fail(sim, "fatal: you must specify a branch to switch to");
  if (createFlags.includes(args[0])) {
    // no commits yet: the new name simply replaces the branch the first commit will make (as git does)
    if (!headId(sim) && !args[2] && "branch" in sim.head) {
      const name = args[1] ?? "";
      if (!BRANCH.test(name) || name.includes("..")) return fail(sim, `fatal: '${name}' is not a valid branch name`);
      return done({ ...sim, head: { branch: name } }, `Switched to a new branch '${name}'`);
    }
    const made = createBranch(sim, args[1] ?? "", args[2]);
    if (!made.ok) return made;
    const r = moveTo(made.sim, { branch: args[1] }, made.sim.branches[args[1]]);
    return "output" in r ? r : done(r, `Switched to a new branch '${args[1]}'`);
  }
  if (args[0] === "--") return restorePaths(sim, args.slice(1), false);
  if (!has(sim.branches, args[0]) && !resolve(sim, args[0]) && (has(sim.index, args[0]) || has(sim.work, args[0]))) return restorePaths(sim, args, false);
  return switchTo(sim, args[0]);
}

function mergeBase(sim: GitSim, a: string, b: string): string | undefined {
  const inA = ancestors(sim, a);
  const both = [...ancestors(sim, b)].filter((id) => inA.has(id));
  const order = new Map(sim.commits.map((c, i) => [c.id, i]));
  return both.sort((x, y) => (order.get(y) ?? 0) - (order.get(x) ?? 0))[0];
}

function merge(sim: GitSim, args: string[]): GitStep {
  let message: string | undefined, noFf = false;
  const refs: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-m") { message = args[++i]; continue; }
    if (args[i] === "--no-ff") { noFf = true; continue; }
    if (args[i] === "--ff") continue;
    if (args[i].startsWith("-")) return fail(sim, `error: unknown option '${args[i]}'`);
    refs.push(args[i]);
  }
  if (refs.length !== 1) return fail(sim, "fatal: give one branch to merge (git merge <branch>)");
  const theirs = resolve(sim, refs[0]);
  const ours = headId(sim);
  if (!theirs) return fail(sim, `merge: ${refs[0]} - not something we can merge`);
  if (!ours) return fail(sim, "fatal: there is no commit to merge into");
  if (dirtyPaths(sim).length) return fail(sim, "error: Your local changes would be overwritten by merge.\nPlease commit your changes or stash them before you merge.\nAborting");
  if (ancestors(sim, ours).has(theirs)) return done(sim, "Already up to date.");
  const theirTree = commitOf(sim, theirs)!.tree;
  if (ancestors(sim, theirs).has(ours) && !noFf) {
    const moved = "branch" in sim.head ? { ...sim, branches: { ...sim.branches, [sim.head.branch]: theirs } } : { ...sim, head: { detached: theirs } };
    return done({ ...moved, index: copy(theirTree), work: copy(theirTree) }, `Updating ${ours}..${theirs}\nFast-forward`);
  }
  const base = commitOf(sim, mergeBase(sim, ours, theirs))?.tree ?? {};
  const mine = commitOf(sim, ours)!.tree;
  const tree: Files = {};
  const conflicts: string[] = [];
  for (const p of [...new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirTree)])].sort()) {
    const b = base[p], o = mine[p], t = theirTree[p];
    if (o !== t && t !== b && o !== b) { conflicts.push(p); continue; }   // both sides changed it, differently
    const v = o === t || t === b ? o : t;                                   // undefined means the file is deleted
    if (v !== undefined) tree[p] = v;
  }
  if (conflicts.length) return fail(sim, `${conflicts.map((p) => `CONFLICT (content): Merge conflict in ${p}`).join("\n")}\nAutomatic merge failed. This lab cannot resolve conflicts, so nothing was changed.`);
  const msg = cleanMessage(message ?? `Merge branch '${refs[0]}'${"branch" in sim.head ? ` into ${sim.head.branch}` : ""}`);
  const next = newCommit({ ...sim, index: tree, work: copy(tree) }, msg, [ours, theirs], tree);
  return done(next, "Merge made by the 'ort' strategy.");
}

function reset(sim: GitSim, args: string[]): GitStep {
  const mode = args.find((a) => a === "--soft" || a === "--mixed" || a === "--hard") ?? "--mixed";
  const rest = args.filter((a) => a !== mode);
  if (rest[0] === "--") rest.shift();
  const asRef = rest.length <= 1 ? resolve(sim, rest[0] ?? "HEAD") : undefined;
  if (rest.length && !asRef) {   // git reset <path>: unstage
    const h = headTree(sim), index = copy(sim.index);
    for (const p of rest) { if (has(h, p)) index[p] = h[p]; else delete index[p]; }
    return done({ ...sim, index }, "Unstaged changes after reset");
  }
  if (!asRef) return rest.length ? fail(sim, `fatal: ambiguous argument '${rest[0]}'`) : done({ ...sim, index: {} });   // no commits yet: unstage everything
  const target = asRef;
  const tree = commitOf(sim, target)!.tree;
  let next: GitSim = "branch" in sim.head ? { ...sim, branches: { ...sim.branches, [sim.head.branch]: target } } : { ...sim, head: { detached: target } };
  if (mode !== "--soft") next = { ...next, index: copy(tree) };
  if (mode === "--hard") next = { ...next, work: copy(tree) };
  const c = commitOf(sim, target)!;
  return done(next, mode === "--hard" ? `HEAD is now at ${c.id} ${c.message}` : "");
}

function restorePaths(sim: GitSim, args: string[], allowStaged = true): GitStep {
  const staged = allowStaged && (args.includes("--staged") || args.includes("-S"));
  const paths = args.filter((a) => !a.startsWith("-"));
  if (!paths.length) return fail(sim, "fatal: you must specify path(s) to restore");
  const h = headTree(sim), index = copy(sim.index), work = copy(sim.work);
  for (const p of paths) {
    if (staged) { if (has(h, p)) index[p] = h[p]; else delete index[p]; continue; }
    if (!has(index, p)) return fail(sim, `error: pathspec '${p}' did not match any file(s) known to git`);
    work[p] = index[p];
  }
  return done({ ...sim, index, work });
}

function rm(sim: GitSim, args: string[], git: boolean): GitStep {
  const cached = args.includes("--cached");
  const paths = args.filter((a) => !a.startsWith("-"));
  if (!paths.length) return fail(sim, git ? "usage: git rm <file>" : "rm: missing operand");
  const index = copy(sim.index), work = copy(sim.work);
  for (const p of paths) {
    if (git && !has(index, p)) return fail(sim, `fatal: pathspec '${p}' did not match any files`);
    if (!git && !has(work, p)) return fail(sim, `rm: cannot remove '${p}': No such file or directory`);
    if (git) delete index[p];
    if (!cached) delete work[p];
  }
  return done({ ...sim, index, work }, git ? paths.map((p) => `rm '${p}'`).join("\n") : "");
}

function mv(sim: GitSim, args: string[]): GitStep {
  const [from, to] = args;
  if (!from || !to || args.length !== 2) return fail(sim, "usage: git mv <source> <destination>");
  if (!has(sim.index, from)) return fail(sim, `fatal: not under version control, source=${from}`);
  if (!PATH.test(to)) return fail(sim, `fatal: bad destination '${to}'`);
  if (has(sim.work, to)) return fail(sim, `fatal: destination exists, source=${from}, destination=${to}`);
  const index = copy(sim.index), work = copy(sim.work);
  index[to] = index[from]; delete index[from];
  work[to] = has(work, from) ? work[from] : index[to]; delete work[from];
  return done({ ...sim, index, work });
}

function diffText(a: Files, b: Files): string {
  const out: string[] = [];
  for (const p of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    if (a[p] === b[p]) continue;
    out.push(`diff --git a/${p} b/${p}`, has(a, p) ? `--- a/${p}` : "--- /dev/null", has(b, p) ? `+++ b/${p}` : "+++ /dev/null");
    if (has(a, p)) for (const l of a[p].replace(/\n$/, "").split("\n")) out.push(`-${l}`);
    if (has(b, p)) for (const l of b[p].replace(/\n$/, "").split("\n")) out.push(`+${l}`);
  }
  return out.join("\n");
}

function show(sim: GitSim, args: string[]): GitStep {
  const id = resolve(sim, args[0] ?? "HEAD");
  const c = commitOf(sim, id);
  if (!c) return fail(sim, `fatal: bad revision '${args[0] ?? "HEAD"}'`);
  const parent = commitOf(sim, c.parents[0])?.tree ?? {};
  return done(sim, `commit ${c.id}\n\n    ${c.message}\n\n${diffText(parent, c.tree)}`.trimEnd());
}

// Before `git init` (slice L6) only these answer; everything else is "not a git repository", as in a real empty folder.
const OUTSIDE_REPO = new Set([undefined, "help", "--help", "version", "--version", "init"]);

function git(sim: GitSim, args: string[]): GitStep {
  const [sub, ...rest] = args;
  if (!sim.initialized && !OUTSIDE_REPO.has(sub)) return fail(sim, "fatal: not a git repository (or any of the parent directories): .git\nhint: run git init first");
  switch (sub) {
    case undefined: case "help": case "--help": return done(sim, HELP);
    case "--version": case "version": return done(sim, "git version 2.45.0 (Open Labs simulator)");
    case "init": return sim.initialized ? done(sim, "Reinitialized existing Git repository in /repo/.git/") : done({ ...sim, initialized: true }, "Initialized empty Git repository in /repo/.git/");
    case "status": return done(sim, status(sim));
    case "add": return add(sim, rest);
    case "commit": return commit(sim, rest);
    case "log": return log(sim, rest);
    case "branch": return branch(sim, rest);
    case "checkout": return checkoutLike(sim, rest, ["-b", "-B"]);
    case "switch": return rest[0] && ["-c", "-C", "--create"].includes(rest[0]) ? checkoutLike(sim, rest, ["-c", "-C", "--create"]) : rest[0] ? switchTo(sim, rest[0]) : fail(sim, "fatal: missing branch or commit argument");
    case "merge": return merge(sim, rest);
    case "reset": return reset(sim, rest);
    case "restore": return restorePaths(sim, rest);
    case "rm": return rm(sim, rest, true);
    case "mv": return mv(sim, rest);
    case "diff": return done(sim, rest.includes("--staged") || rest.includes("--cached") ? diffText(headTree(sim), sim.index) : diffText(sim.index, sim.work));
    case "show": return show(sim, rest);
    default: return fail(sim, `git: '${sub}' is not a git command in this lab. Type help to see what you can use.`);
  }
}

// ---- plain shell commands for files ----
function writeFile(sim: GitSim, path: string, text: string, append: boolean): GitStep {
  if (!PATH.test(path)) return fail(sim, `bash: ${path}: invalid file name`);
  if (!has(sim.work, path) && Object.keys(sim.work).length >= MAX_FILES) return fail(sim, `bash: ${path}: this lab allows at most ${MAX_FILES} files`);
  const next = append && has(sim.work, path) ? sim.work[path] + text : text;
  if (next.length > LIMITS.fileText) return fail(sim, `bash: ${path}: file too large for this lab`);
  return done({ ...sim, work: { ...sim.work, [path]: next } });
}

export const HELP = [
  "Git: init, status, add, commit -m / -am, log [--oneline], branch [-d|-D|-m], checkout [-b], switch [-c], merge [--no-ff] [-m],",
  "     reset [--soft|--mixed|--hard], restore [--staged], rm [--cached], mv, diff [--staged], show",
  "Files: ls, cat <file>, echo \"text\" > <file>, echo \"text\" >> <file>, touch <file>, rm <file>, pwd, clear",
].join("\n");

// Runs one command line. Never throws: bad input gives an error message and leaves the repository as it was.
export function runGit(sim: GitSim, line: string): GitStep {
  const trimmed = line.trim();
  if (!trimmed) return done(sim);
  if (trimmed.length > LIMITS.command) return fail(sim, `bash: command too long (at most ${LIMITS.command} characters)`);
  const w = words(trimmed);
  if (!w) return fail(sim, "bash: unexpected end of line (a quote is not closed)");
  const [cmd, ...args] = w;
  switch (cmd) {
    case "git": return git(sim, args);
    case "help": return done(sim, HELP);
    case "pwd": return done(sim, "/repo");
    case "ls": return done(sim, Object.keys(sim.work).sort().join("\n"));
    case "cat": {
      if (!args.length) return fail(sim, "cat: missing file operand");
      const missing = args.find((p) => !has(sim.work, p));
      return missing ? fail(sim, `cat: ${missing}: No such file or directory`) : done(sim, args.map((p) => sim.work[p].replace(/\n$/, "")).join("\n"));
    }
    case "touch": {
      let s = sim;
      for (const p of args) { if (has(s.work, p)) continue; const r = writeFile(s, p, "", false); if (!r.ok) return r; s = r.sim; }
      return args.length ? done(s) : fail(sim, "touch: missing file operand");
    }
    case "echo": {
      const at = args.findIndex((a) => a === ">" || a === ">>");
      const text = (at < 0 ? args : args.slice(0, at)).join(" ") + "\n";
      if (at < 0) return done(sim, text.replace(/\n$/, ""));
      const target = args[at + 1];
      if (!target || args.length !== at + 2) return fail(sim, "bash: syntax error near unexpected token `newline'");
      return writeFile(sim, target, text, args[at] === ">>");
    }
    case "rm": return rm(sim, args.filter((a) => a !== "-f"), false);
    case "mkdir": case "cd": return done(sim, "This lab keeps every file in the top folder of the repository.");
    default: return fail(sim, `bash: ${cmd}: command not found. Type help to see what you can use.`);
  }
}

// Replays a whole log from the starting repository: what Submit does on the server and the solution check does in the editor.
export function replayGit(start: GitRepoState, commands: string[]): { state: GitRepoState; sim: GitSim; outputs: string[] } {
  let sim = startGit(start);
  const outputs: string[] = [];
  for (const c of commands.slice(0, MAX_LOG)) {
    if (c.trim() === "clear") { outputs.push(""); continue; }
    const r = runGit(sim, c);
    sim = r.sim;
    outputs.push(r.output);
  }
  return { state: repoState(sim), sim, outputs };
}
