// lib/labs/linuxSim.ts
// A small, pure Linux shell simulator for Open Labs (slice L5, docs/architecture/open-labs.md sections 6 and 17). The same code runs the
// learner's terminal in the browser and replays the learner's command log on the server for Submit. Nothing here runs a real shell:
// every command is parsed and applied to a plain map of paths. Deterministic: no clock, no randomness, no environment.
//
// Supported: pwd cd ls (-l -a -F -1) cat (-n) echo (-n -e) touch mkdir (-p) rmdir rm (-r -f) cp (-r) mv head tail (-n) wc (-l -w -c)
// grep (-i -n -v -c -l -r -E -F) find (-name -iname -type -maxdepth -mindepth) chmod (octal and u+x style, -R) chown (explained only)
// sort (-r -n -u) uniq (-c -d) cut (-d -f -c) tee (-a) whoami help, `--help` on every command, pipes |, redirects > >> < 2>, && || ;,
// quotes, \ escapes, ~, $HOME $USER $PWD, and * ? [abc] wildcards. No scripting (no loops, if, functions, $( ) or background jobs).
import { LIMITS, type FsNode, type LinuxStarter } from "./types";

type DirEntry = { dir: true; mode: string };
type FileEntry = { text: string; mode: string };
type Entry = DirEntry | FileEntry;
type Fs = Record<string, Entry>;                   // absolute path -> entry; "/" is always a folder
export type LinuxSim = { fs: Fs; cwd: string; prev: string; home: string; user: string; work: number };
export type LinuxStep = { sim: LinuxSim; output: string; ok: boolean };

export const MAX_LOG = 200;                         // commands a learner may send with one Submit (the author's solution keeps LIMITS.commands)
export const MAX_TEXT = 200_000;                    // characters in all files together
export const MAX_WORK = 20_000_000;                 // search steps (grep, find) in one session, so a replay always ends quickly
const MAX_OUT = 20_000;                             // characters shown for one command
const MAX_PATTERN = 200;

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isDir = (e: Entry | undefined): e is DirEntry => !!e && "dir" in e;
const isFile = (e: Entry | undefined): e is FileEntry => !!e && "text" in e;

// ---- paths ----
function normalize(path: string): string {
  const out: string[] = [];
  for (const p of path.split("/")) { if (!p || p === ".") continue; if (p === "..") out.pop(); else out.push(p); }
  return `/${out.join("/")}`;
}
const absOf = (sim: LinuxSim, p: string) => normalize(p.startsWith("/") ? p : `${sim.cwd}/${p}`);
const parentOf = (p: string) => (p === "/" ? "/" : p.slice(0, p.lastIndexOf("/")) || "/");
const baseOf = (p: string) => (p === "/" ? "/" : p.slice(p.lastIndexOf("/") + 1));
const join = (dir: string, name: string) => (dir === "/" ? `/${name}` : `${dir}/${name}`);
const depthOf = (p: string) => (p === "/" ? 0 : p.split("/").length - 1);
const inside = (p: string, dir: string) => dir === "/" || p === dir || p.startsWith(`${dir}/`);
const childrenOf = (fs: Fs, dir: string) => Object.keys(fs).filter((k) => k !== "/" && parentOf(k) === dir).map(baseOf).sort(cmp);
const subtree = (fs: Fs, dir: string) => Object.keys(fs).filter((k) => inside(k, dir)).sort(cmp);
function cmp(a: string, b: string) { return a < b ? -1 : a > b ? 1 : 0; }
const NAME_OK = (n: string) => n.length > 0 && n.length <= 100 && !/[\u0000-\u001f\u007f]/.test(n);
const totalText = (fs: Fs) => Object.values(fs).reduce((n, e) => n + (isFile(e) ? e.text.length : 0), 0);
function normMode(m: string) { return m.length === 4 && m[0] === "0" ? m.slice(1) : m; }

// ---- start and finish ----
export function startLinux(start: LinuxStarter): LinuxSim {
  let fs: Fs = {};
  const walk = (n: FsNode, path: string) => {
    if ("dir" in n) {
      fs[path] = { dir: true, mode: normMode(n.mode ?? "755") };
      for (const [name, child] of Object.entries(n.dir)) walk(child, join(path, name));
    } else fs[path] = { text: n.file, mode: normMode(n.mode ?? "644") };
  };
  if (start?.tree && "dir" in start.tree) walk(start.tree, "/");
  if (!isDir(fs["/"])) fs = { "/": { dir: true, mode: "755" } };
  let cwd = normalize(start?.cwd || "/");
  if (!isDir(fs[cwd])) cwd = "/";
  const m = /^\/home\/([^/]+)/.exec(cwd);
  const user = m ? m[1] : "learner";
  const home = m ? `/home/${m[1]}` : isDir(fs["/home/learner"]) ? "/home/learner" : "/";
  return { fs, cwd, prev: cwd, home, user, work: 0 };
}

// The simulator's files as the L1 tree (lib/labs/types.ts FsNode); modes are written only when they differ from 755 (folder) or 644 (file).
export function treeOf(sim: LinuxSim): FsNode {
  const nodes = new Map<string, FsNode>();
  for (const p of Object.keys(sim.fs).sort(cmp)) {
    const e = sim.fs[p];
    const node: FsNode = isDir(e) ? { dir: {} } : { file: e.text };
    if (e.mode !== (isDir(e) ? "755" : "644")) node.mode = e.mode;
    nodes.set(p, node);
    if (p !== "/") { const parent = nodes.get(parentOf(p)); if (parent && "dir" in parent) parent.dir[baseOf(p)] = node; }
  }
  return nodes.get("/") ?? { dir: {} };
}
export function starterOf(sim: LinuxSim): LinuxStarter { return { tree: treeOf(sim), cwd: sim.cwd }; }

// The prompt, as a terminal shows it: learner@labs:~/projects$
export function promptOf(sim: LinuxSim): string {
  const where = sim.home !== "/" && inside(sim.cwd, sim.home) ? `~${sim.cwd.slice(sim.home.length)}` : sim.cwd;
  return `${sim.user}@labs:${where}$`;
}

// Every folder and file, for the file panel: depth-first, folders and files in name order.
export function listTree(sim: LinuxSim): { path: string; name: string; depth: number; dir: boolean }[] {
  const out: { path: string; name: string; depth: number; dir: boolean }[] = [];
  const walk = (dir: string) => {
    for (const name of childrenOf(sim.fs, dir)) {
      const p = join(dir, name);
      out.push({ path: p, name, depth: depthOf(p) - 1, dir: isDir(sim.fs[p]) });
      if (isDir(sim.fs[p])) walk(p);
    }
  };
  walk("/");
  return out;
}

// ---- text helpers ----
const lines = (t: string) => (t === "" ? [] : t.replace(/\n$/, "").split("\n"));
const joinLines = (ls: string[]) => (ls.length ? `${ls.join("\n")}\n` : "");
function utf8Length(s: string): number {
  let n = 0;
  for (const ch of s) { const c = ch.codePointAt(0) as number; n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; }
  return n;
}
function permString(mode: string, dir: boolean): string {
  const m = mode.slice(-3);
  return (dir ? "d" : "-") + [...m].map((d) => { const n = Number(d); return `${n & 4 ? "r" : "-"}${n & 2 ? "w" : "-"}${n & 1 ? "x" : "-"}`; }).join("");
}

// ---- wildcards (fnmatch): * ? [abc] [a-z] [!abc]; greedy with one backtrack point, so it is linear-ish, never exponential ----
function classAt(pat: string, i: number): { test: (c: string) => boolean; end: number } | null {
  let j = i + 1, neg = false;
  if (pat[j] === "!" || pat[j] === "^") { neg = true; j++; }
  const items: [string, string][] = [];
  let first = true;
  while (j < pat.length && (pat[j] !== "]" || first)) {
    first = false;
    let a = pat[j];
    if (a === "\\" && j + 1 < pat.length) { j++; a = pat[j]; }
    if (pat[j + 1] === "-" && j + 2 < pat.length && pat[j + 2] !== "]") { items.push([a, pat[j + 2]]); j += 3; } else { items.push([a, a]); j++; }
  }
  if (j >= pat.length) return null;
  return { test: (c) => items.some(([lo, hi]) => c >= lo && c <= hi) !== neg, end: j + 1 };
}
export function globMatch(pat: string, name: string, icase = false): boolean {
  if (icase) { pat = pat.toLowerCase(); name = name.toLowerCase(); }
  let p = 0, n = 0, starP = -1, starN = 0;
  while (n < name.length) {
    if (p < pat.length) {
      const c = pat[p];
      if (c === "*") { starP = ++p; starN = n; continue; }
      if (c === "?") { p++; n++; continue; }
      if (c === "[") { const k = classAt(pat, p); if (k) { if (k.test(name[n])) { p = k.end; n++; continue; } } else if (name[n] === "[") { p++; n++; continue; } }
      else if (c === "\\" && p + 1 < pat.length) { if (pat[p + 1] === name[n]) { p += 2; n++; continue; } }
      else if (c === name[n]) { p++; n++; continue; }
    }
    if (starP < 0) return false;
    p = starP; n = ++starN;
  }
  while (pat[p] === "*") p++;
  return p === pat.length;
}
const hasGlob = (pat: string) => /(^|[^\\])[*?[]/.test(pat);
const unescape = (pat: string) => pat.replace(/\\(.)/g, "$1");

// A word with wildcards becomes the matching paths (as typed, relative or absolute), in name order; no match keeps the word.
function expand(sim: LinuxSim, w: Word): string[] {
  if (!w.glob) return [w.text];
  const absolute = w.pat.startsWith("/");
  const segs = w.pat.split("/").filter((s) => s !== "");
  let cands: { abs: string; shown: string }[] = [{ abs: absolute ? "/" : sim.cwd, shown: absolute ? "/" : "" }];
  for (const seg of segs) {
    const next: { abs: string; shown: string }[] = [];
    for (const c of cands) {
      if (!isDir(sim.fs[c.abs])) continue;
      const add = (name: string) => next.push({ abs: normalize(join(c.abs, name)), shown: c.shown === "" ? name : c.shown.endsWith("/") ? c.shown + name : `${c.shown}/${name}` });
      if (!hasGlob(seg)) { const name = unescape(seg); if (name === "." || name === ".." || has(sim.fs, normalize(join(c.abs, name)))) add(name); continue; }
      for (const name of childrenOf(sim.fs, c.abs)) if ((!name.startsWith(".") || seg.startsWith(".")) && globMatch(seg, name)) add(name);
    }
    cands = next;
    if (!cands.length) break;
  }
  return cands.length ? cands.map((c) => c.shown) : [w.text];
}

// ---- the command line: words, operators, pipelines ----
type Word = { text: string; pat: string; glob: boolean };
type Op = "|" | "||" | "&&" | ";" | ">" | ">>" | "<" | "2>" | "2>>";
type Tok = { w: Word } | { op: Op };
const REDIRECT = new Set<Op>([">", ">>", "<", "2>", "2>>"]);
const escGlob = (s: string) => s.replace(/[*?[\]\\]/g, "\\$&");

function lex(sim: LinuxSim, line: string): Tok[] | string {
  const toks: Tok[] = [];
  let text = "", pat = "", glob = false, inWord = false;
  const flush = () => { if (inWord) toks.push({ w: { text, pat, glob } }); text = ""; pat = ""; glob = false; inWord = false; };
  const lit = (s: string) => { text += s; pat += escGlob(s); inWord = true; };
  const vars: Record<string, string> = { HOME: sim.home, USER: sim.user, PWD: sim.cwd, LOGNAME: sim.user, SHELL: "/bin/bash" };
  const variable = (i: number): { value: string; next: number } | string => {
    if (line[i + 1] === "(") return "$( ) is not available in this lab";
    if (line[i + 1] === "{") { const end = line.indexOf("}", i); if (end < 0) return "bad substitution"; return { value: vars[line.slice(i + 2, end)] ?? "", next: end + 1 }; }
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(line.slice(i + 1));
    if (!m) return { value: "$", next: i + 1 };
    return { value: vars[m[0]] ?? "", next: i + 1 + m[0].length };
  };
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (/\s/.test(ch)) { flush(); i++; continue; }
    if (ch === "#" && !inWord) break;
    if (ch === "'") { const end = line.indexOf("'", i + 1); if (end < 0) return "unexpected end of line (a quote is not closed)"; lit(line.slice(i + 1, end)); i = end + 1; continue; }
    if (ch === '"') {
      let j = i + 1, s = "";
      while (j < line.length && line[j] !== '"') {
        if (line[j] === "\\" && j + 1 < line.length && '"\\$`'.includes(line[j + 1])) { s += line[j + 1]; j += 2; continue; }
        if (line[j] === "`") return "backquotes are not available in this lab";
        if (line[j] === "$") { const v = variable(j); if (typeof v === "string") return v; s += v.value; j = v.next; continue; }
        s += line[j++];
      }
      if (j >= line.length) return "unexpected end of line (a quote is not closed)";
      lit(s); inWord = true; i = j + 1; continue;
    }
    if (ch === "\\") { if (i + 1 < line.length) lit(line[i + 1]); i += 2; continue; }
    if (ch === "$") { const v = variable(i); if (typeof v === "string") return v; lit(v.value); i = v.next; continue; }
    if (ch === "`") return "backquotes are not available in this lab";
    if (ch === "~" && !inWord && (i + 1 === line.length || /[\s/|;&<>]/.test(line[i + 1]))) { lit(sim.home); i++; continue; }
    if (ch === "|" || ch === "&" || ch === ";" || ch === ">" || ch === "<") {
      const two = line.slice(i, i + 2);
      if (ch === ">" && inWord && text === "2" && pat === "2") { inWord = false; text = ""; pat = ""; toks.push({ op: two === ">>" ? "2>>" : "2>" }); i += two === ">>" ? 2 : 1; continue; }
      flush();
      if (two === "||" || two === "&&" || two === ">>") { toks.push({ op: two as Op }); i += 2; continue; }
      if (ch === "&") return line[i + 1] === ">" ? "&> is not available in this lab; use > and 2>" : "running commands in the background (&) is not available in this lab";
      toks.push({ op: ch as Op }); i++; continue;
    }
    if (ch === "*" || ch === "?" || ch === "[") { text += ch; pat += ch; glob = true; inWord = true; i++; continue; }
    if (ch === "]") { text += ch; pat += ch; inWord = true; i++; continue; }
    lit(ch); i++;
  }
  flush();
  return toks;
}

type Stage = { words: Word[]; redirs: { op: Op; target: Word }[] };
type Pipeline = { stages: Stage[]; after: "&&" | "||" | ";" | null };
function parse(toks: Tok[]): Pipeline[] | string {
  const out: Pipeline[] = [];
  let pipe: Pipeline = { stages: [], after: null };
  let stage: Stage = { words: [], redirs: [] };
  const endStage = (tokenShown: string) => { if (!stage.words.length && !stage.redirs.length) return `syntax error near unexpected token \`${tokenShown}'`; pipe.stages.push(stage); stage = { words: [], redirs: [] }; return null; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if ("w" in t) { stage.words.push(t.w); continue; }
    if (REDIRECT.has(t.op)) {
      const next = toks[i + 1];
      if (!next || !("w" in next)) return `syntax error near unexpected token \`${next && "op" in next ? next.op : "newline"}'`;
      stage.redirs.push({ op: t.op, target: next.w }); i++; continue;
    }
    const e = endStage(t.op);
    if (e) return e;
    if (t.op === "|") continue;
    out.push(pipe);
    pipe = { stages: [], after: t.op as Pipeline["after"] };
  }
  if (stage.words.length || stage.redirs.length) pipe.stages.push(stage);
  else if (pipe.stages.length) return "syntax error near unexpected token `newline'";   // "ls |"
  if (pipe.stages.length) out.push(pipe);
  else if (pipe.after === "&&" || pipe.after === "||") return "syntax error near unexpected token `newline'";
  return out;
}

// ---- file changes (every one checks the limits of section 17) ----
type Res = { sim: LinuxSim; out: string; err: string; code: number };
const okRes = (sim: LinuxSim, out = ""): Res => ({ sim, out, err: "", code: 0 });
const errRes = (sim: LinuxSim, err: string, out = ""): Res => ({ sim, out, err: err.endsWith("\n") ? err : `${err}\n`, code: 1 });

// Checks a whole new file map: names, depth, how many entries, how much text. Returns the problem, or null.
function limitProblem(fs: Fs, changed: string[]): string | null {
  for (const p of changed) {
    if (depthOf(p) > LIMITS.depth) return `this lab allows folders at most ${LIMITS.depth} deep`;
    if (p !== "/" && !NAME_OK(baseOf(p))) return `'${baseOf(p).slice(0, 30)}' is not a valid name in this lab`;
    const e = fs[p];
    if (isFile(e) && e.text.length > LIMITS.fileText) return `a file may hold at most ${LIMITS.fileText} characters in this lab`;
  }
  if (Object.keys(fs).length > LIMITS.nodes) return `this lab allows at most ${LIMITS.nodes} files and folders`;
  if (totalText(fs) > MAX_TEXT) return `this lab allows at most ${MAX_TEXT} characters in all files together`;
  return null;
}

function writeFile(sim: LinuxSim, shown: string, text: string, append: boolean, who: string): Res {
  if (shown === "/dev/null") return okRes(sim);
  const p = absOf(sim, shown);
  const e = sim.fs[p];
  if (isDir(e)) return errRes(sim, `${who}: ${shown}: Is a directory`);
  if (!isDir(sim.fs[parentOf(p)])) return errRes(sim, `${who}: ${shown}: No such file or directory`);
  const fs = { ...sim.fs, [p]: { text: append && isFile(e) ? e.text + text : text, mode: e?.mode ?? "644" } };
  const problem = limitProblem(fs, [p]);
  return problem ? errRes(sim, `${who}: ${shown}: ${problem}`) : okRes({ ...sim, fs });
}

function readFile(sim: LinuxSim, shown: string, who: string): { text: string } | { err: string } {
  if (shown === "/dev/null") return { text: "" };
  const e = sim.fs[absOf(sim, shown)];
  if (!e) return { err: `${who}: ${shown}: No such file or directory` };
  if (isDir(e)) return { err: `${who}: ${shown}: Is a directory` };
  return { text: e.text };
}

// ---- options ----
type Opts = { f: Set<string>; v: Record<string, string>; rest: string[] };
function opts(cmd: string, args: string[], flags: string, values = ""): Opts | string {
  const f = new Set<string>(), v: Record<string, string> = {}, rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--") { rest.push(...args.slice(i + 1)); break; }
    if (!a.startsWith("-") || a === "-") { rest.push(a); continue; }
    if (a.startsWith("--")) return `${cmd}: unrecognized option '${a}'\nType help to see what this lab supports.`;
    for (let j = 1; j < a.length; j++) {
      const c = a[j];
      if (values.includes(c)) { const val = a.slice(j + 1) || args[++i]; if (val === undefined) return `${cmd}: option requires an argument -- '${c}'`; v[c] = val; break; }
      if (!flags.includes(c)) return `${cmd}: invalid option -- '${c}'\nType help to see what this lab supports.`;
      f.add(c);
    }
  }
  return { f, v, rest };
}

// The texts a filter reads: its file arguments, or what came through the pipe.
function inputs(sim: LinuxSim, cmd: string, files: string[], stdin: string): { texts: { name: string; text: string }[]; err: string } {
  if (!files.length) return { texts: [{ name: "", text: stdin }], err: "" };
  const texts: { name: string; text: string }[] = [];
  let err = "";
  for (const f of files) {
    if (f === "-") { texts.push({ name: "-", text: stdin }); continue; }
    const r = readFile(sim, f, cmd);
    if ("err" in r) err += `${r.err}\n`; else texts.push({ name: f, text: r.text });
  }
  return { texts, err };
}
const filtered = (sim: LinuxSim, out: string, err: string): Res => ({ sim, out, err, code: err ? 1 : 0 });

// ---- grep patterns: a small regular-expression subset run as a state set (time is length x pattern, never exponential) ----
type Item = { test: (c: string) => boolean; optional: boolean; repeat: boolean };
type Pattern = { items: Item[]; start: boolean; end: boolean };
function compile(src: string, ext: boolean, fixed: boolean, icase: boolean): Pattern | string {
  if (src.length > MAX_PATTERN) return `the pattern is longer than ${MAX_PATTERN} characters`;
  const p = icase ? src.toLowerCase() : src;
  const items: Item[] = [];
  const one = (test: (c: string) => boolean) => items.push({ test, optional: false, repeat: false });
  if (fixed) { for (const c of p) one((x) => x === c); return { items, start: false, end: false }; }
  let i = 0, start = false, end = false;
  if (p[0] === "^") { start = true; i = 1; }
  for (; i < p.length; i++) {
    const c = p[i];
    if (c === "$" && i === p.length - 1) { end = true; break; }
    if (c === ".") { one(() => true); continue; }
    if (c === "[") { const k = classAt(p, i); if (!k) return "unmatched [ in the pattern"; one(k.test); i = k.end - 1; continue; }
    const quant = (q: string) => {
      const last = items[items.length - 1];
      if (!last) { one((x) => x === q); return; }
      if (q === "*") { last.optional = true; last.repeat = true; }
      else if (q === "?") last.optional = true;
      else items.push({ test: last.test, optional: true, repeat: true });   // x+ is x then x*
    };
    if (c === "*") { quant("*"); continue; }
    if (c === "\\" && i + 1 < p.length) {
      const n = p[++i];
      if (!ext && (n === "+" || n === "?")) { quant(n); continue; }
      if (!ext && "(){}|".includes(n)) return "groups, | and {n} are not available in this lab";
      one((x) => x === n); continue;
    }
    if (ext && (c === "+" || c === "?")) { quant(c); continue; }
    if (ext && "(){}|".includes(c)) return "groups, | and {n} are not available in this lab";
    one((x) => x === c);
  }
  return { items, start, end };
}
function matches(pt: Pattern, line: string, icase: boolean, sim: LinuxSim): boolean {
  const s = icase ? line.toLowerCase() : line;
  const m = pt.items.length;
  sim.work += (s.length + 1) * (m + 1);
  const close = (set: Set<number>) => { for (const k of [...set].sort((a, b) => a - b)) for (let j = k; j < m && pt.items[j].optional; j++) set.add(j + 1); return set; };
  let cur = close(new Set([0]));
  if (!pt.end && cur.has(m)) return true;
  for (const ch of s) {
    const next = new Set<number>();
    for (const k of cur) if (k < m && pt.items[k].test(ch)) next.add(pt.items[k].repeat ? k : k + 1);
    if (!pt.start) next.add(0);
    cur = close(next);
    if (!pt.end && cur.has(m)) return true;
    if (!cur.size) return false;
  }
  return cur.has(m);
}

// ---- commands ----
type Ctx = { sim: LinuxSim; args: string[]; stdin: string };
const ONE_LINE_HELP: Record<string, string> = {
  pwd: "pwd: print the folder you are in",
  cd: "cd [folder]: go to a folder (cd .. goes up, cd ~ or cd goes home, cd - goes back)",
  ls: "ls [-l] [-a] [-F] [-1] [path...]: list a folder",
  cat: "cat [-n] [file...]: print files (or what comes through the pipe)",
  echo: "echo [-n] [-e] text: print text; echo text > file writes a file, >> adds to it",
  touch: "touch file...: create empty files",
  mkdir: "mkdir [-p] folder...: create folders (-p also creates the folders above)",
  rmdir: "rmdir folder...: remove empty folders",
  rm: "rm [-r] [-f] path...: remove files (-r also folders and what is in them)",
  cp: "cp [-r] source... target: copy files (-r also folders)",
  mv: "mv source... target: move or rename",
  head: "head [-n N] [file...]: the first lines (10 unless -n says otherwise)",
  tail: "tail [-n N] [file...]: the last lines (10 unless -n says otherwise)",
  wc: "wc [-l] [-w] [-c] [file...]: count lines, words and bytes",
  grep: "grep [-i] [-n] [-v] [-c] [-l] [-r] [-E] [-F] pattern [file...]: lines that match (., *, [abc], ^ and $; + and ? with -E)",
  find: "find [path...] [-name pattern] [-iname pattern] [-type f|d] [-maxdepth N] [-mindepth N]: find files and folders",
  chmod: "chmod [-R] mode path...: change permissions (600, 755, u+x, go-w, a=r)",
  chown: "chown owner path...: change the owner (needs sudo, which this lab does not have)",
  sort: "sort [-r] [-n] [-u] [file...]: sort lines",
  uniq: "uniq [-c] [-d] [file...]: drop repeated lines next to each other (-c counts them)",
  cut: "cut -d X -f N[,M|N-M] [file...] or cut -c N-M: take columns",
  tee: "tee [-a] file...: write what comes through the pipe to files and pass it on",
  whoami: "whoami: print your user name",
  help: "help: list the commands of this lab",
  clear: "clear: clear the screen (the files stay as they are)",
};
export const HELP = [
  "Commands: pwd cd ls cat echo touch mkdir rmdir rm cp mv head tail wc grep find chmod chown sort uniq cut tee whoami clear",
  "Joining:  a | b (pipe), > file (write), >> file (add), < file (read), 2> file (errors), a && b, a || b, a ; b",
  "Also:     \"quotes\", 'quotes', ~ for your home folder, * ? [abc] wildcards, <command> --help",
].join("\n");
const NOT_HERE: Record<string, string> = {
  nano: "an editor", vi: "an editor", vim: "an editor", emacs: "an editor", code: "an editor", sudo: "sudo", su: "su", apt: "installing", "apt-get": "installing",
  yum: "installing", brew: "installing", ssh: "network", curl: "network", wget: "network", ping: "network", python: "Python (try the Python track)", python3: "Python (try the Python track)",
  bash: "starting a new shell", sh: "starting a new shell", sed: "sed", awk: "awk", tar: "tar", zip: "zip", unzip: "unzip", ln: "links", ps: "processes", kill: "processes", top: "processes",
  history: "history (press the Up key instead)", man: "", which: "which", export: "variables", alias: "aliases", source: "scripts", date: "the clock", tree: "tree (look at the Files panel)",
  less: "less (use cat, head or tail)", more: "more (use cat, head or tail)", diff: "diff",
};

function cmdLs(c: Ctx): Res {
  const o = opts("ls", c.args, "laAF1h");
  if (typeof o === "string") return errRes(c.sim, o);
  const all = o.f.has("a"), almost = o.f.has("A"), long = o.f.has("l"), mark = o.f.has("F");
  const targets = o.rest.length ? o.rest : ["."];
  const show = (name: string, p: string) => {
    const e = c.sim.fs[p];
    const suffix = mark ? (isDir(e) ? "/" : isFile(e) && /[1357]/.test(e.mode.slice(-3)) ? "*" : "") : "";
    if (!long) return name + suffix;
    const size = isDir(e) ? 4096 : utf8Length((e as FileEntry).text);
    return `${permString(e.mode, isDir(e))} 1 ${c.sim.user} ${c.sim.user} ${String(size).padStart(5)} ${name}${suffix}`;
  };
  let err = "";
  const files: string[] = [], dirs: string[] = [];
  for (const t of targets) {
    const p = absOf(c.sim, t);
    const e = c.sim.fs[p];
    if (!e) err += `ls: cannot access '${t}': No such file or directory\n`;
    else if (isDir(e)) dirs.push(t); else files.push(t);
  }
  const blocks: string[] = [];
  if (files.length) blocks.push(joinLines(files.sort(cmp).map((f) => show(f, absOf(c.sim, f)))));
  for (const d of dirs.sort(cmp)) {
    const p = absOf(c.sim, d);
    const names = childrenOf(c.sim.fs, p).filter((n) => all || almost || !n.startsWith("."));
    const rows = [...(all ? [show(".", p), show("..", parentOf(p))] : []), ...names.map((n) => show(n, join(p, n)))];
    blocks.push((targets.length > 1 ? `${d}:\n` : "") + joinLines(rows));
  }
  return { sim: c.sim, out: blocks.join(targets.length > 1 ? "\n" : ""), err, code: err ? 2 : 0 };
}

function cmdCd(c: Ctx): Res {
  if (c.args.length > 1) return errRes(c.sim, "cd: too many arguments");
  const t = c.args[0] ?? c.sim.home;
  const target = t === "-" ? c.sim.prev : t;
  const p = absOf(c.sim, target);
  const e = c.sim.fs[p];
  if (!e) return errRes(c.sim, `cd: ${t}: No such file or directory`);
  if (!isDir(e)) return errRes(c.sim, `cd: ${t}: Not a directory`);
  return okRes({ ...c.sim, cwd: p, prev: c.sim.cwd }, t === "-" ? `${p}\n` : "");
}

function cmdCat(c: Ctx): Res {
  const o = opts("cat", c.args, "n");
  if (typeof o === "string") return errRes(c.sim, o);
  const r = inputs(c.sim, "cat", o.rest, c.stdin);
  let text = r.texts.map((t) => t.text).join("");
  if (o.f.has("n")) text = joinLines(lines(text).map((l, i) => `${String(i + 1).padStart(6)}\t${l}`));
  return filtered(c.sim, text, r.err);
}

function cmdEcho(c: Ctx): Res {
  let args = c.args, newline = true, escapes = false;
  while (args.length && /^-[neE]+$/.test(args[0])) { if (args[0].includes("n")) newline = false; if (args[0].includes("e")) escapes = true; args = args.slice(1); }
  let text = args.join(" ");
  if (escapes) text = text.replace(/\\([ntr\\])/g, (_, ch: string) => (ch === "n" ? "\n" : ch === "t" ? "\t" : ch === "r" ? "\r" : "\\"));
  return okRes(c.sim, newline ? `${text}\n` : text);
}

function cmdTouch(c: Ctx): Res {
  if (!c.args.length) return errRes(c.sim, "touch: missing file operand");
  if (c.args.some((t) => t.startsWith("-"))) return errRes(c.sim, "touch: options are not available in this lab");
  let sim = c.sim, err = "";
  for (const t of c.args) {
    if (has(sim.fs, absOf(sim, t))) continue;
    if (!isDir(sim.fs[parentOf(absOf(sim, t))])) { err += `touch: cannot touch '${t}': No such file or directory\n`; continue; }
    const r = writeFile(sim, t, "", false, "touch");
    if (r.code) err += r.err; else sim = r.sim;
  }
  return { sim, out: "", err, code: err ? 1 : 0 };
}

function cmdMkdir(c: Ctx): Res {
  const o = opts("mkdir", c.args, "pv");
  if (typeof o === "string") return errRes(c.sim, o);
  if (!o.rest.length) return errRes(c.sim, "mkdir: missing operand");
  let fs = { ...c.sim.fs }, err = "";
  const made: string[] = [];
  for (const t of o.rest) {
    const p = absOf(c.sim, t);
    if (has(fs, p)) { if (!(o.f.has("p") && isDir(fs[p]))) err += `mkdir: cannot create directory '${t}': File exists\n`; continue; }
    if (o.f.has("p")) {
      const segs = p.split("/").filter(Boolean);
      let cur = "/", bad = false;
      for (const s of segs) {
        cur = join(cur, s);
        if (!has(fs, cur)) { fs[cur] = { dir: true, mode: "755" }; made.push(cur); }
        else if (!isDir(fs[cur])) { err += `mkdir: cannot create directory '${t}': Not a directory\n`; bad = true; break; }
      }
      if (bad) continue;
    } else {
      if (!isDir(fs[parentOf(p)])) { err += `mkdir: cannot create directory '${t}': No such file or directory\n`; continue; }
      fs[p] = { dir: true, mode: "755" }; made.push(p);
    }
  }
  const problem = limitProblem(fs, made);
  if (problem) return errRes(c.sim, `mkdir: ${problem}`);
  return { sim: { ...c.sim, fs }, out: "", err, code: err ? 1 : 0 };
}

const refuseHere = (sim: LinuxSim, p: string) => inside(sim.cwd, p);
const HERE_MSG = "you are inside it; cd out of it first";

function cmdRmdir(c: Ctx): Res {
  if (!c.args.length) return errRes(c.sim, "rmdir: missing operand");
  const fs = { ...c.sim.fs };
  let err = "";
  for (const t of c.args) {
    const p = absOf(c.sim, t);
    if (!has(fs, p)) { err += `rmdir: failed to remove '${t}': No such file or directory\n`; continue; }
    if (!isDir(fs[p])) { err += `rmdir: failed to remove '${t}': Not a directory\n`; continue; }
    if (refuseHere(c.sim, p)) { err += `rmdir: failed to remove '${t}': ${HERE_MSG}\n`; continue; }
    if (childrenOf(fs, p).length) { err += `rmdir: failed to remove '${t}': Directory not empty\n`; continue; }
    delete fs[p];
  }
  return { sim: { ...c.sim, fs }, out: "", err, code: err ? 1 : 0 };
}

function cmdRm(c: Ctx): Res {
  const o = opts("rm", c.args, "rRfvid");
  if (typeof o === "string") return errRes(c.sim, o);
  const rec = o.f.has("r") || o.f.has("R"), force = o.f.has("f");
  if (!o.rest.length) return force ? okRes(c.sim) : errRes(c.sim, "rm: missing operand");
  const fs = { ...c.sim.fs };
  let err = "";
  for (const t of o.rest) {
    const p = absOf(c.sim, t);
    if (p === "/") { err += "rm: it is dangerous to operate recursively on '/'\n"; continue; }
    if (!has(fs, p)) { if (!force) err += `rm: cannot remove '${t}': No such file or directory\n`; continue; }
    if (isDir(fs[p]) && !rec) { err += `rm: cannot remove '${t}': Is a directory\n`; continue; }
    if (refuseHere(c.sim, p)) { err += `rm: cannot remove '${t}': ${HERE_MSG}\n`; continue; }
    for (const k of subtree(fs, p)) delete fs[k];
  }
  return { sim: { ...c.sim, fs }, out: "", err, code: err ? 1 : 0 };
}

// cp and mv share the target rule: an existing folder receives the sources inside it; otherwise the single source takes the target's name.
function copyOrMove(c: Ctx, move: boolean): Res {
  const name = move ? "mv" : "cp";
  const o = opts(name, c.args, move ? "fivn" : "rRaipvfn");
  if (typeof o === "string") return errRes(c.sim, o);
  const rec = move || o.f.has("r") || o.f.has("R") || o.f.has("a");
  if (o.rest.length < 2) return errRes(c.sim, o.rest.length ? `${name}: missing destination file operand after '${o.rest[0]}'` : `${name}: missing file operand`);
  const dest = o.rest[o.rest.length - 1], sources = o.rest.slice(0, -1);
  const destAbs = absOf(c.sim, dest);
  const destIsDir = isDir(c.sim.fs[destAbs]);
  if (sources.length > 1 && !destIsDir) return errRes(c.sim, `${name}: target '${dest}' is not a directory`);
  const fs = { ...c.sim.fs };
  const changed: string[] = [];
  let err = "";
  for (const s of sources) {
    const src = absOf(c.sim, s);
    const e = fs[src];
    if (!e) { err += `${name}: cannot stat '${s}': No such file or directory\n`; continue; }
    if (isDir(e) && !rec) { err += `cp: -r not specified; omitting directory '${s}'\n`; continue; }
    const target = destIsDir ? join(destAbs, baseOf(src)) : destAbs;
    if (target === src) { err += `${name}: '${s}' and '${dest}' are the same file\n`; continue; }
    if (isDir(e) && inside(target, src)) { err += `${name}: cannot ${move ? "move" : "copy"} a directory, '${s}', into itself\n`; continue; }
    if (move && refuseHere(c.sim, src)) { err += `mv: cannot move '${s}': ${HERE_MSG}\n`; continue; }
    if (!isDir(fs[parentOf(target)])) { err += `${name}: cannot create '${dest}': No such file or directory\n`; continue; }
    const existing = fs[target];
    if (isFile(e) && isDir(existing)) { err += `${name}: cannot overwrite directory '${dest}' with non-directory\n`; continue; }
    if (isDir(e) && isFile(existing)) { err += `${name}: cannot overwrite non-directory '${dest}' with directory '${s}'\n`; continue; }
    if (move && isDir(e) && isDir(existing) && childrenOf(fs, target).length) { err += `mv: cannot move '${s}' to '${dest}': Directory not empty\n`; continue; }
    const moved = subtree(fs, src);
    if (isDir(e)) {
      const clash = moved.find((k) => { const t = target + k.slice(src.length); return has(fs, t) && isDir(fs[t]) !== isDir(fs[k]); });
      if (clash) { err += `${name}: cannot overwrite '${target + clash.slice(src.length)}'\n`; continue; }
    }
    const copies = moved.map((k) => [target + k.slice(src.length), fs[k]] as const);
    if (move) for (const k of moved) delete fs[k];
    for (const [t, entry] of copies) { fs[t] = { ...entry }; changed.push(t); }
  }
  const problem = limitProblem(fs, changed);
  if (problem) return errRes(c.sim, `${name}: ${problem}`);
  return { sim: { ...c.sim, fs }, out: "", err, code: err ? 1 : 0 };
}

function headTail(c: Ctx, tail: boolean): Res {
  const name = tail ? "tail" : "head";
  let args = c.args;
  const short = args.findIndex((a) => /^-\d+$/.test(a));
  let count = 10;
  if (short >= 0) { count = Number(args[short].slice(1)); args = args.filter((_, i) => i !== short); }
  const o = opts(name, args, "qv", "n");
  if (typeof o === "string") return errRes(c.sim, o);
  if (o.v.n !== undefined) { if (!/^\d+$/.test(o.v.n)) return errRes(c.sim, `${name}: invalid number of lines: '${o.v.n}'`); count = Number(o.v.n); }
  const r = inputs(c.sim, name, o.rest, c.stdin);
  const many = r.texts.length > 1;
  const out = r.texts.map((t, i) => {
    const ls = lines(t.text);
    const part = joinLines(tail ? (count ? ls.slice(-count) : []) : ls.slice(0, count));
    return many ? `${i ? "\n" : ""}==> ${t.name} <==\n${part}` : part;
  }).join("");
  return filtered(c.sim, out, r.err);
}

function cmdWc(c: Ctx): Res {
  const o = opts("wc", c.args, "lwcm");
  if (typeof o === "string") return errRes(c.sim, o);
  const pick = ["l", "w", "c", "m"].filter((k) => o.f.has(k));
  const which = pick.length ? pick : ["l", "w", "c"];
  const r = inputs(c.sim, "wc", o.rest, c.stdin);
  const count = (t: string): Record<string, number> => ({ l: (t.match(/\n/g) ?? []).length, w: t.split(/\s+/).filter(Boolean).length, c: utf8Length(t), m: [...t].length });
  const rows = r.texts.map((t) => ({ name: t.name, n: count(t.text) }));
  if (rows.length > 1) rows.push({ name: "total", n: rows.reduce((a, x) => ({ l: a.l + x.n.l, w: a.w + x.n.w, c: a.c + x.n.c, m: a.m + x.n.m }), { l: 0, w: 0, c: 0, m: 0 }) });
  const width = which.length === 1 ? 1 : Math.max(...rows.flatMap((x) => which.map((k) => String(x.n[k]).length)));
  const out = joinLines(rows.map((x) => [...which.map((k) => String(x.n[k]).padStart(width)), ...(x.name ? [x.name] : [])].join(" ")));
  return filtered(c.sim, out, r.err);
}

function cmdGrep(c: Ctx): Res {
  const o = opts("grep", c.args, "invclrREFHhqws", "e");
  if (typeof o === "string") return errRes(c.sim, o);
  const rest = [...o.rest];
  const src = o.v.e ?? rest.shift();
  if (src === undefined) return errRes(c.sim, "usage: grep [-i] [-n] [-v] [-c] [-l] [-r] pattern [file...]");
  if (o.f.has("w")) return errRes(c.sim, "grep: -w is not available in this lab");
  const icase = o.f.has("i");
  const pt = compile(src, o.f.has("E"), o.f.has("F"), icase);
  if (typeof pt === "string") return errRes(c.sim, `grep: ${pt}`);
  const rec = o.f.has("r") || o.f.has("R");
  let err = "";
  let texts: { name: string; text: string }[] = [];
  let walkedDir = false;
  if (rec) {
    for (const t of rest.length ? rest : ["."]) {
      const p = absOf(c.sim, t);
      const e = c.sim.fs[p];
      if (!e) { err += `grep: ${t}: No such file or directory\n`; continue; }
      if (isFile(e)) { texts.push({ name: t, text: e.text }); continue; }
      walkedDir = true;
      for (const k of subtree(c.sim.fs, p)) {
        const f = c.sim.fs[k];
        if (!isFile(f)) continue;
        const rel = k.slice(p === "/" ? 1 : p.length + 1);
        texts.push({ name: rest.length ? (t.endsWith("/") ? t + rel : `${t}/${rel}`) : rel, text: f.text });
      }
    }
  } else {
    const r = inputs(c.sim, "grep", rest, c.stdin);
    texts = r.texts; err = r.err;
  }
  const prefix = !o.f.has("h") && (o.f.has("H") || texts.length > 1 || walkedDir);
  const out: string[] = [];
  let any = false;
  for (const t of texts) {
    let n = 0;
    const ls = lines(t.text);
    for (let i = 0; i < ls.length; i++) {
      if (c.sim.work > MAX_WORK) return errRes(c.sim, "grep: this lab has searched too much in one go; press Reset to start again");
      const hit = matches(pt, ls[i], icase, c.sim) !== o.f.has("v");
      if (!hit) continue;
      n++; any = true;
      if (o.f.has("c") || o.f.has("l") || o.f.has("q")) continue;
      out.push(`${prefix ? `${t.name}:` : ""}${o.f.has("n") ? `${i + 1}:` : ""}${ls[i]}`);
    }
    if (o.f.has("c")) out.push(`${prefix ? `${t.name}:` : ""}${n}`);
    if (o.f.has("l") && n) out.push(t.name || "(standard input)");
  }
  return { sim: c.sim, out: o.f.has("q") ? "" : joinLines(out), err, code: err ? 2 : any ? 0 : 1 };
}

function cmdFind(c: Ctx): Res {
  const starts: string[] = [];
  let i = 0;
  while (i < c.args.length && !c.args[i].startsWith("-") && c.args[i] !== "!" && c.args[i] !== "(") starts.push(c.args[i++]);
  let name: string | undefined, iname: string | undefined, type: string | undefined, maxdepth = Infinity, mindepth = 0;
  while (i < c.args.length) {
    const a = c.args[i], v = c.args[i + 1];
    if (a === "-print") { i++; continue; }
    if (["-exec", "-execdir", "-delete", "-ok"].includes(a)) return errRes(c.sim, `find: ${a} is not available in this lab; use the results with rm, cp or mv yourself`);
    if (!["-name", "-iname", "-type", "-maxdepth", "-mindepth"].includes(a)) return errRes(c.sim, `find: unknown predicate '${a}'\nType find --help to see what this lab supports.`);
    if (v === undefined) return errRes(c.sim, `find: missing argument to '${a}'`);
    if (a === "-name") name = v; else if (a === "-iname") iname = v;
    else if (a === "-type") { if (v !== "f" && v !== "d") return errRes(c.sim, `find: -type ${v} is not available in this lab (use f or d)`); type = v; }
    else { if (!/^\d+$/.test(v)) return errRes(c.sim, `find: invalid number '${v}' for ${a}`); if (a === "-maxdepth") maxdepth = Number(v); else mindepth = Number(v); }
    i += 2;
  }
  const out: string[] = [];
  let err = "";
  const walk = (abs: string, shown: string, depth: number) => {
    const e = c.sim.fs[abs];
    c.sim.work += 50;
    const base = depth === 0 ? baseOf(abs) : shown.slice(shown.lastIndexOf("/") + 1);
    const ok = depth >= mindepth && (!type || (type === "d") === isDir(e)) && (name === undefined || globMatch(name, base)) && (iname === undefined || globMatch(iname, base, true));
    if (ok) out.push(shown);
    if (isDir(e) && depth < maxdepth) for (const ch of childrenOf(c.sim.fs, abs)) walk(join(abs, ch), shown.endsWith("/") ? shown + ch : `${shown}/${ch}`, depth + 1);
  };
  for (const s of starts.length ? starts : ["."]) {
    const p = absOf(c.sim, s);
    if (!has(c.sim.fs, p)) { err += `find: '${s}': No such file or directory\n`; continue; }
    walk(p, s, 0);
  }
  return { sim: c.sim, out: joinLines(out), err, code: err ? 1 : 0 };
}

// 600, 0755, u+x, go-w, a=r, +x (several joined by commas).
export function applyMode(mode: string, spec: string, dir: boolean): string | null {
  if (/^[0-7]{3,4}$/.test(spec)) return normMode(spec);
  const digits = mode.slice(-3).split("").map(Number);
  const special = mode.length === 4 ? mode[0] : "";
  for (const part of spec.split(",")) {
    const m = /^([ugoa]*)([-+=])([rwxX]*)$/.exec(part);
    if (!m) return null;
    const who = m[1] === "" || m[1].includes("a") ? "ugo" : m[1];
    const anyX = digits.some((d) => d & 1);
    const bits = [...m[3]].reduce((n, b) => n | (b === "r" ? 4 : b === "w" ? 2 : b === "x" || (b === "X" && (dir || anyX)) ? 1 : 0), 0);
    "ugo".split("").forEach((w, i) => {
      if (!who.includes(w)) return;
      digits[i] = m[2] === "+" ? digits[i] | bits : m[2] === "-" ? digits[i] & ~bits : bits;
    });
  }
  return special + digits.join("");
}

function cmdChmod(c: Ctx): Res {
  let args = c.args, recursive = false;
  if (args[0] === "-R") { recursive = true; args = args.slice(1); }
  const [spec, ...paths] = args;
  if (!spec || !paths.length) return errRes(c.sim, spec ? `chmod: missing operand after '${spec}'` : "chmod: missing operand");
  const fs = { ...c.sim.fs };
  let err = "";
  for (const t of paths) {
    const p = absOf(c.sim, t);
    if (!has(fs, p)) { err += `chmod: cannot access '${t}': No such file or directory\n`; continue; }
    for (const k of recursive ? subtree(fs, p) : [p]) {
      const e = fs[k];
      const next = applyMode(e.mode, spec, isDir(e));
      if (next === null) return errRes(c.sim, `chmod: invalid mode: '${spec}'`);
      fs[k] = { ...e, mode: next };
    }
  }
  return { sim: { ...c.sim, fs }, out: "", err, code: err ? 1 : 0 };
}

function cmdSort(c: Ctx): Res {
  const o = opts("sort", c.args, "rnuf");
  if (typeof o === "string") return errRes(c.sim, o);
  const r = inputs(c.sim, "sort", o.rest, c.stdin);
  const num = (s: string) => { const m = /^\s*(-?\d+(?:\.\d+)?)/.exec(s); return m ? Number(m[1]) : 0; };
  const key = (s: string) => (o.f.has("f") ? s.toLowerCase() : s);
  let ls = r.texts.flatMap((t) => lines(t.text));
  ls = ls.map((l, i) => [l, i] as const).sort((a, b) => (o.f.has("n") ? num(a[0]) - num(b[0]) || cmp(a[0], b[0]) : cmp(key(a[0]), key(b[0]))) || a[1] - b[1]).map((x) => x[0]);
  if (o.f.has("r")) ls.reverse();
  if (o.f.has("u")) ls = ls.filter((l, i) => i === 0 || key(l) !== key(ls[i - 1]));
  return filtered(c.sim, joinLines(ls), r.err);
}

function cmdUniq(c: Ctx): Res {
  const o = opts("uniq", c.args, "cdu");
  if (typeof o === "string") return errRes(c.sim, o);
  const r = inputs(c.sim, "uniq", o.rest.slice(0, 1), c.stdin);
  const groups: { line: string; n: number }[] = [];
  for (const l of r.texts.flatMap((t) => lines(t.text))) { const g = groups[groups.length - 1]; if (g && g.line === l) g.n++; else groups.push({ line: l, n: 1 }); }
  const kept = groups.filter((g) => (!o.f.has("d") || g.n > 1) && (!o.f.has("u") || g.n === 1));
  return filtered(c.sim, joinLines(kept.map((g) => (o.f.has("c") ? `${String(g.n).padStart(7)} ${g.line}` : g.line))), r.err);
}

function ranges(spec: string): ((n: number) => boolean) | null {
  const parts = spec.split(",");
  const tests: ((n: number) => boolean)[] = [];
  for (const p of parts) {
    const m = /^(\d*)(-?)(\d*)$/.exec(p);
    if (!m || (!m[1] && !m[3]) || m[1] === "0") return null;
    const lo = m[1] ? Number(m[1]) : 1, hi = m[2] ? (m[3] ? Number(m[3]) : Infinity) : lo;
    tests.push((n) => n >= lo && n <= hi);
  }
  return (n) => tests.some((t) => t(n));
}
function cmdCut(c: Ctx): Res {
  const o = opts("cut", c.args, "s", "dfc");
  if (typeof o === "string") return errRes(c.sim, o);
  if ((o.v.f === undefined) === (o.v.c === undefined)) return errRes(c.sim, "cut: give either -f (with -d) or -c, for example cut -d , -f 2");
  const pick = ranges(o.v.f ?? o.v.c);
  if (!pick) return errRes(c.sim, `cut: invalid field list '${o.v.f ?? o.v.c}'`);
  const delim = o.v.d ?? "\t";
  if (delim.length !== 1) return errRes(c.sim, "cut: the delimiter must be a single character");
  const r = inputs(c.sim, "cut", o.rest, c.stdin);
  const out = r.texts.flatMap((t) => lines(t.text)).flatMap((l) => {
    if (o.v.c !== undefined) return [[...l].filter((_, i) => pick(i + 1)).join("")];
    if (!l.includes(delim)) return o.f.has("s") ? [] : [l];
    return [l.split(delim).filter((_, i) => pick(i + 1)).join(delim)];
  });
  return filtered(c.sim, joinLines(out), r.err);
}

function cmdTee(c: Ctx): Res {
  const o = opts("tee", c.args, "a");
  if (typeof o === "string") return errRes(c.sim, o);
  let sim = c.sim, err = "";
  for (const f of o.rest) { const r = writeFile(sim, f, c.stdin, o.f.has("a"), "tee"); if (r.code) err += r.err; else sim = r.sim; }
  return { sim, out: c.stdin, err, code: err ? 1 : 0 };
}

function exec(c: Ctx): Res {
  const [cmd, ...args] = c.args;
  const ctx = { ...c, args };
  if (args.includes("--help") && has(ONE_LINE_HELP, cmd)) return okRes(c.sim, `${ONE_LINE_HELP[cmd]}\n`);
  switch (cmd) {
    case "pwd": return okRes(c.sim, `${c.sim.cwd}\n`);
    case "cd": return cmdCd(ctx);
    case "ls": return cmdLs(ctx);
    case "cat": return cmdCat(ctx);
    case "echo": return cmdEcho(ctx);
    case "touch": return cmdTouch(ctx);
    case "mkdir": return cmdMkdir(ctx);
    case "rmdir": return cmdRmdir(ctx);
    case "rm": return cmdRm(ctx);
    case "cp": return copyOrMove(ctx, false);
    case "mv": return copyOrMove(ctx, true);
    case "head": return headTail(ctx, false);
    case "tail": return headTail(ctx, true);
    case "wc": return cmdWc(ctx);
    case "grep": return cmdGrep(ctx);
    case "find": return cmdFind(ctx);
    case "chmod": return cmdChmod(ctx);
    case "chown": case "chgrp": return errRes(c.sim, `${cmd}: changing the owner needs sudo, which this lab does not have. Every file here belongs to ${c.sim.user}.`);
    case "sort": return cmdSort(ctx);
    case "uniq": return cmdUniq(ctx);
    case "cut": return cmdCut(ctx);
    case "tee": return cmdTee(ctx);
    case "whoami": return okRes(c.sim, `${c.sim.user}\n`);
    case "help": return okRes(c.sim, `${HELP}\n`);
    case "true": return okRes(c.sim);
    case "false": return { sim: c.sim, out: "", err: "", code: 1 };
    case "man": return args[0] && has(ONE_LINE_HELP, args[0]) ? okRes(c.sim, `${ONE_LINE_HELP[args[0]]}\n`) : errRes(c.sim, `man: no page for ${args[0] ?? "that"} in this lab. Type help to see the commands.`);
    default:
      if (has(NOT_HERE, cmd)) return errRes(c.sim, `${cmd}: ${NOT_HERE[cmd] || cmd} is not available in this lab.${["nano", "vi", "vim", "emacs", "code"].includes(cmd) ? ' Write files with echo "text" > file.' : ""}`);
      return { sim: c.sim, out: "", err: `${cmd}: command not found. Type help to see what you can use.\n`, code: 127 };
  }
}

function runPipeline(sim: LinuxSim, stages: Stage[]): Res {
  let stdin = "", err = "", last: Res = okRes(sim);
  for (let k = 0; k < stages.length; k++) {
    const st = stages[k];
    const argv: string[] = [];
    for (const w of st.words) argv.push(...expand(sim, w));
    let errTo: { file: string; append: boolean } | null = null, outTo: { file: string; append: boolean } | null = null, failed = "";
    for (const r of st.redirs) {
      const t = expand(sim, r.target);
      if (t.length !== 1) { failed = `bash: ${r.target.text}: ambiguous redirect`; break; }
      if (r.op === "<") { const f = readFile(sim, t[0], "bash"); if ("err" in f) { failed = f.err; break; } stdin = f.text; }
      else if (r.op === "2>" || r.op === "2>>") errTo = { file: t[0], append: r.op === "2>>" };
      else outTo = { file: t[0], append: r.op === ">>" };
    }
    if (failed) { last = errRes(sim, failed); err += last.err; stdin = ""; continue; }
    // the shell creates (or empties) the target before the command runs, as bash does
    if (outTo && !outTo.append) { const w = writeFile(sim, outTo.file, "", false, "bash"); if (w.code) { last = w; err += w.err; stdin = ""; continue; } sim = w.sim; }
    last = argv.length ? exec({ sim, args: argv, stdin }) : okRes(sim);
    sim = last.sim;
    let out = last.out, stepErr = last.err;
    if (outTo) { const w = writeFile(sim, outTo.file, out, true, "bash"); if (w.code) { stepErr += w.err; last = { ...last, code: 1 }; } else sim = w.sim; out = ""; }
    if (errTo) { const w = writeFile(sim, errTo.file, stepErr, errTo.append, "bash"); if (!w.code) { sim = w.sim; stepErr = ""; } }
    err += stepErr;
    stdin = out;
    if (k === stages.length - 1) last = { ...last, sim, out };
  }
  return { sim, out: last.out, err, code: last.code };
}

// Runs one command line. Never throws: bad input gives an error message and leaves the files as they were.
export function runLinux(sim: LinuxSim, line: string): LinuxStep {
  const trimmed = line.trim();
  if (!trimmed) return { sim, output: "", ok: true };
  if (trimmed.length > LIMITS.command) return { sim, output: `bash: command too long (at most ${LIMITS.command} characters)`, ok: false };
  const toks = lex(sim, trimmed);
  if (typeof toks === "string") return { sim, output: `bash: ${toks}`, ok: false };
  const plan = parse(toks);
  if (typeof plan === "string") return { sim, output: `bash: ${plan}`, ok: false };
  let s = { ...sim }, shown = "", code = 0;
  for (const p of plan) {
    if ((p.after === "&&" && code !== 0) || (p.after === "||" && code === 0)) continue;
    const r = runPipeline(s, p.stages);
    s = r.sim; code = r.code; shown += r.out + r.err;
  }
  let output = shown.replace(/\n$/, "");
  if (output.length > MAX_OUT) output = `${output.slice(0, MAX_OUT)}\n… (output cut at ${MAX_OUT} characters)`;
  return { sim: s, output, ok: code === 0 };
}

// Replays a whole log from the starting files: what Submit does on the server and the solution check does in the editor.
export function replayLinux(start: LinuxStarter, commands: string[]): { tree: FsNode; sim: LinuxSim; outputs: string[] } {
  let sim = startLinux(start);
  const outputs: string[] = [];
  for (const c of commands.slice(0, MAX_LOG)) {
    if (c.trim() === "clear") { outputs.push(""); continue; }
    const r = runLinux(sim, c);
    sim = r.sim;
    outputs.push(r.output);
  }
  return { tree: treeOf(sim), sim, outputs };
}
