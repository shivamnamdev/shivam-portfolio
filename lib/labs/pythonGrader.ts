// lib/labs/pythonGrader.ts
// Turns Python checks into a grader script for the sandboxed worker (lib/runExam.ts, lib/examWorker.mjs) and for the browser Run worker
// (public/labs/py-run-worker.js, sample tests only). Pure and runs in both places (no Buffer): builds text and reads a report.
// The check data is passed as base64 JSON, never pasted into the script, so an author's text cannot become code in the grader.
// Open practice is self-graded and gives no certificate: learner code shares Python's module objects with the grader, so a determined learner
// can tamper with their own result. That is accepted (docs/architecture/open-labs.md section 12); hidden tests never leave the server.
import type { CheckResult, PythonCheck } from "./types";
import { fromBase64, toBase64 } from "./b64";
import { MAX_PATTERN_LINE, parsePattern } from "./outputPattern";

export const MARKER = "@@LAB:";

export function buildPythonGrader(checks: PythonCheck[], nonce: string): string {
  // a pattern test carries its regular expression, built here so the grader and lib/labs/outputPattern.ts cannot disagree
  const prepared = checks.map((c) => {
    if (c.kind !== "stdout" || c.compare !== "pattern") return c;
    const p = parsePattern(c.expected);
    return { ...c, regex: p.ok ? p.source : null };
  });
  const payload = toBase64(JSON.stringify(prepared));
  if (!/^[A-Za-z0-9-]{8,64}$/.test(nonce)) throw new Error("nonce must be 8 to 64 letters, digits or dashes");
  return `
import base64, json, io, builtins, contextlib, sys, re
_NONCE = "${nonce}"
_checks = json.loads(base64.b64decode("${payload}").decode("utf-8"))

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

def _run(stdin_text):
    lines = iter(stdin_text.split("\\n") if stdin_text else [])
    def fake_input(prompt=""):
        sys.stdout.write(str(prompt))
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
    try:
        if c["kind"] == "stdout":
            out, ns, err = _run(c.get("stdin", ""))
            actual = out if err is None else out + "\\n[" + err + "]"
            passed = err is None and (_matches(out, c.get("regex")) if c.get("compare") == "pattern" else _same(out, c["expected"], c.get("compare", "trim")))
        else:
            out, ns, err = _run("")
            if err is not None:
                actual = "[" + err + "]"
            else:
                if c.get("setup"): exec(compile(c["setup"], "setup", "exec"), ns)
                value = eval(compile(c["call"], "call", "eval"), ns)
                want = c["expected"].strip()
                actual = repr(value)
                passed = actual == want or str(value) == want
    except BaseException as e:
        actual = "[" + type(e).__name__ + ": " + str(e) + "]"
    _results.append({"id": c["id"], "pass": bool(passed), "actual": actual[:2000]})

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
      out.push({ id: r.id, pass: r.pass, ...(typeof r.actual === "string" ? { actual: r.actual } : {}) });
    }
    return out;
  } catch { return null; }
}
