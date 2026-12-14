// lib/labs/pythonGrader.ts
// Turns Python checks into a grader script for the sandboxed worker (lib/runExam.ts, lib/examWorker.mjs) and for the browser Run worker
// (public/labs/py-run-worker.js, sample tests only). Pure and runs in both places (no Buffer): builds text and reads a report.
// The check data is passed as base64 JSON, never pasted into the script, so an author's text cannot become code in the grader.
// Open practice is self-graded and gives no certificate: learner code shares Python's module objects with the grader, so a determined learner
// can tamper with their own result. That is accepted (docs/architecture/open-labs.md section 12); hidden tests never leave the server.
import { filesForCheck } from "./files";
import type { CheckResult, FileMap, PythonCheck } from "./types";
import { fromBase64, toBase64 } from "./b64";
import { codeRuleFailure } from "./describe";
import { MAX_PATTERN_LINE, parsePattern } from "./outputPattern";

export const MARKER = "@@LAB:";
export const MAX_ACTUAL = 2000;   // longer output is cut in the report

// `files`: the lab's starting files; a check's own files replace those of the same name (docs/architecture/labs-multi-file.md).
export function buildPythonGrader(checks: PythonCheck[], nonce: string, files?: FileMap): string {
  // a pattern test carries its regular expression, built here so the grader and lib/labs/outputPattern.ts cannot disagree
  const prepared = checks.map((c) => {
    if (c.kind === "code") return { ...c, message: codeRuleFailure(c.rule) };
    if ((c.kind !== "stdout" && c.kind !== "file") || c.compare !== "pattern") return c;
    const p = parsePattern(c.expected);
    return { ...c, regex: p.ok ? p.source : null };
  });
  const payload = toBase64(JSON.stringify(prepared.map((c) => ("files" in c && c.files ? { ...c, files: filesForCheck(files, c.files) } : c))));
  const starterPayload = toBase64(JSON.stringify(files ?? {}));
  if (!/^[A-Za-z0-9-]{8,64}$/.test(nonce)) throw new Error("nonce must be 8 to 64 letters, digits or dashes");
  return `
import base64, json, io, builtins, contextlib, sys, re, ast
_NONCE = "${nonce}"
_checks = json.loads(base64.b64decode("${payload}").decode("utf-8"))
_starter_files = json.loads(base64.b64decode("${starterPayload}").decode("utf-8"))

def _same(actual, expected, mode):
    def lf(s): return s.replace("\\r\\n", "\\n").replace("\\r", "\\n")
    def trim(s): return "\\n".join(l.rstrip(" \\t") for l in lf(s).split("\\n")).strip()
    if mode == "exact": return lf(actual) == lf(expected)
    if mode == "trim": return trim(actual) == trim(expected)
    return trim(actual).lower() == trim(expected).lower()

def _matches(actual, regex):
    if regex is None: return False
    lines = [l.rstrip(" \\t") for l in actual.replace("\\r\\n", "\\n").replace("\\r", "\\n").split("\\n")]
    if any(len(l) > ${MAX_PATTERN_LINE} for l in lines): return False
    return re.fullmatch(regex, "\\n".join(lines).strip("\\n")) is not None

def _callee(f):
    if isinstance(f, ast.Name): return f.id
    return f.attr if isinstance(f, ast.Attribute) else None

# A code rule (lib/labs/types.ts CodeRule), judged from the syntax tree of the learner's code. Read from the text of the code only.
def _rule_holds(rule):
    nodes = list(ast.walk(ast.parse(_exam_code, "main.py")))
    def of(*types): return [n for n in nodes if isinstance(n, types)]
    funcs = of(ast.FunctionDef, ast.AsyncFunctionDef)
    calls = of(ast.Call)
    variables = {n.id for n in of(ast.Name) if isinstance(n.ctx, ast.Store)} | {a.arg for a in of(ast.arg)}
    def recursion():
        for f in funcs:
            for n in ast.walk(f):
                if not isinstance(n, ast.Call) or _callee(n.func) != f.name: continue
                if isinstance(n.func, ast.Name) or (isinstance(n.func.value, ast.Name) and n.func.value.id in ("self", "cls")): return True
        return False
    def has(name):
        if name == "recursion": return recursion()
        types = {"for": (ast.For, ast.AsyncFor), "while": (ast.While,), "loop": (ast.For, ast.AsyncFor, ast.While), "if": (ast.If,),
                 "def": (ast.FunctionDef, ast.AsyncFunctionDef), "class": (ast.ClassDef,), "try": (ast.Try,),
                 "comprehension": (ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp), "f-string": (ast.JoinedStr,)}[name]
        return len(of(*types)) > 0
    kind = rule["type"]
    if kind == "uses": return has(rule["construct"])
    if kind == "avoids": return not has(rule["construct"])
    if kind == "defines-function":
        return any(f.name == rule["name"] and ("params" not in rule or len(f.args.posonlyargs + f.args.args + f.args.kwonlyargs) == rule["params"]) for f in funcs)
    if kind == "calls": return any(_callee(n.func) == rule["name"] for n in calls)
    if kind == "never-calls":
        name = rule["name"]
        if any(isinstance(n.func, ast.Attribute) and n.func.attr == name for n in calls): return False
        own = variables | {f.name for f in funcs} | {c.name for c in of(ast.ClassDef)}
        return name in own or not any(n.id == name and isinstance(n.ctx, ast.Load) for n in of(ast.Name))
    if kind == "never-imports":
        found = [a.name for n in of(ast.Import) for a in n.names] + [n.module or "" for n in of(ast.ImportFrom)]
        return all(m.split(".")[0] != rule["module"] for m in found)
    if kind == "prints-variable":
        return any(isinstance(m, ast.Name) and m.id in variables for n in calls if _callee(n.func) == "print" for a in n.args for m in ast.walk(a))
    return False

def _clean():
    # every pass and every test starts with an empty working folder, so files of an earlier pass are not seen again
    import os, shutil
    if not os.getcwd().startswith("/home"): return
    for n in os.listdir("."):
        try:
            if os.path.isdir(n) and not os.path.islink(n): shutil.rmtree(n)
            else: os.remove(n)
        except OSError: pass

def _seed(files):
    import os
    if not os.getcwd().startswith("/home"): return
    for n, t in files.items():
        with open(n, "w", encoding="utf-8", newline="") as f: f.write(t)

def _run(stdin_text, files):
    _clean()
    _seed(files)
    lines = iter(stdin_text.split("\\n") if stdin_text else [])
    # the prompt of input() is left out of the output: only what the program prints is judged
    def fake_input(prompt=""):
        try: return next(lines)
        except StopIteration: raise EOFError("EOF when reading a line")
    ns = {"__name__": "__main__", "__file__": "main.py"}
    buf = io.StringIO()
    old = builtins.input
    builtins.input = fake_input
    err = None
    try:
        with contextlib.redirect_stdout(buf):
            exec(compile(_exam_code, "main.py", "exec"), ns)
    except BaseException as e:
        err = type(e).__name__ + ": " + str(e)
    finally:
        builtins.input = old
    return buf.getvalue(), ns, err

_results = []
for c in _checks:
    passed = False
    actual = ""
    failed = False
    try:
        if c["kind"] == "code":
            passed = _rule_holds(c["rule"])
            actual = "" if passed else c["message"]
        elif c["kind"] == "stdout":
            out, ns, err = _run(c.get("stdin", ""), c.get("files", _starter_files))
            failed = err is not None
            actual = out if err is None else out + "\\n[" + err + "]"
            passed = err is None and (_matches(out, c.get("regex")) if c.get("compare") == "pattern" else _same(out, c["expected"], c.get("compare", "trim")))
        elif c["kind"] == "file":
            out, ns, err = _run(c.get("stdin", ""), c.get("files", _starter_files))
            if err is not None:
                failed = True
                actual = "[" + err + "]"
            else:
                for v in list(ns.values()):
                    try:
                        if hasattr(v, "flush") and hasattr(v, "closed") and not v.closed: v.flush()
                    except BaseException: pass
                try:
                    with open(c["path"], "r", encoding="utf-8", newline="") as fh: got = fh.read()
                except FileNotFoundError:
                    got = None
                    failed = True
                    actual = "[" + c["path"] + " was not created]"
                if got is not None:
                    actual = got
                    passed = _matches(got, c.get("regex")) if c.get("compare") == "pattern" else _same(got, c["expected"], c.get("compare", "trim"))
        else:
            out, ns, err = _run("", c.get("files", _starter_files))
            if err is not None:
                failed = True
                actual = "[" + err + "]"
            else:
                if c.get("setup"): exec(compile(c["setup"], "setup", "exec"), ns)
                value = eval(compile(c["call"], "call", "eval"), ns)
                want = c["expected"].strip()
                actual = repr(value)
                passed = actual == want or str(value) == want
    except BaseException as e:
        failed = True
        actual = "[" + type(e).__name__ + ": " + str(e) + "]"
    _results.append({"id": c["id"], "pass": bool(passed), "actual": actual[:${MAX_ACTUAL}], **({"error": True} if failed else {})})

print("\\n${MARKER}" + _NONCE + ":" + base64.b64encode(json.dumps(_results).encode("utf-8")).decode("ascii"))
score = int(100 * sum(1 for r in _results if r["pass"]) / max(1, len(_results)))
`;
}

// Reads the results from the worker's report. The line carries the one-time nonce, so text the learner's own program printed cannot pass for it.
export function parsePythonReport(report: string, nonce: string): CheckResult[] | null {
  const prefix = `${MARKER}${nonce}:`;
  const line = report.split("\n").reverse().find((l) => l.startsWith(prefix));
  if (!line) return null;
  try {
    const data = JSON.parse(fromBase64(line.slice(prefix.length).trim()));
    if (!Array.isArray(data)) return null;
    const out: CheckResult[] = [];
    for (const r of data) {
      if (!r || typeof r.id !== "string" || typeof r.pass !== "boolean") return null;
      out.push({ id: r.id, pass: r.pass, ...(typeof r.actual === "string" ? { actual: r.actual } : {}), ...(r.error === true ? { error: true } : {}) });
    }
    return out;
  } catch { return null; }
}
