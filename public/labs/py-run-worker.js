// public/labs/py-run-worker.js
// Open Labs in the learner's browser (lib/labs/browserRun.ts starts it). Two jobs, both in a Web Worker so an endless loop never freezes the page:
// the page ends the worker after its time limit and starts a new one. Nothing here is trusted: Submit is graded again on the server.
//  - grade (default): the learner's code against the SAMPLE tests, with the same grader script the server uses (lib/labs/pythonGrader.ts).
//  - run: the learner's program on its own, for "Run" (lib/labs/interactiveRun.ts, docs/architecture/labs-run-with-input.md). input() is answered from
//    `answers` in order; the first input() without an answer stops the program and is reported as `need` (the page asks and sends the program again).
/* global importScripts, loadPyodide */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.25.0/full/";
importScripts(PYODIDE + "pyodide.js");
let ready = null;

const RUN_PROGRAM = `
import sys, io, builtins, traceback, json
class _NeedInput(BaseException):
    pass
_out = io.StringIO()
_answers = json.loads(_run_answers)
_state = {"used": 0, "need": None}
def _input(prompt=""):
    prompt = str(prompt)
    _out.write(prompt)
    if _state["used"] < len(_answers):
        value = str(_answers[_state["used"]])
        _state["used"] += 1
        _out.write(value + "\\n")
        return value
    _state["need"] = prompt
    raise _NeedInput()
import os
def _clean():
    # every pass and every test starts with an empty working folder, so files of an earlier pass are not seen again
    import shutil
    if not os.getcwd().startswith("/home"): return
    for n in os.listdir("."):
        try:
            if os.path.isdir(n) and not os.path.islink(n): shutil.rmtree(n)
            else: os.remove(n)
        except OSError: pass
_clean()
if os.getcwd().startswith("/home"):
    for _n, _t in json.loads(_run_files).items():
        with open(_n, "w", encoding="utf-8", newline="") as _f: _f.write(_t)
builtins.input = _input
sys.stdout = _out
sys.stderr = _out
_failure = None
try:
    exec(compile(_run_code, "main.py", "exec"), {"__name__": "__main__"})
except _NeedInput:
    pass
except SystemExit:
    pass
except BaseException as e:
    _failure = "".join(traceback.format_exception(type(e), e, e.__traceback__.tb_next if e.__traceback__ else None)).rstrip()
`;

self.onmessage = async (e) => {
  const { id, mode, code, grader, answers, files } = e.data || {};
  try {
    ready = ready || loadPyodide({ indexURL: PYODIDE });
    const py = await ready;
    py.globals.set("_exam_code", code);
    if (mode === "run") {
      py.globals.set("_run_code", code);
      py.globals.set("_run_answers", JSON.stringify(Array.isArray(answers) ? answers.map(String) : []));
      py.globals.set("_run_files", JSON.stringify(files && typeof files === "object" ? files : {}));
      await py.runPythonAsync(RUN_PROGRAM);
      // a program that swallowed the stop (a bare "except:") still counts as waiting for its input
      const need = py.runPython("_state['need']");
      const failure = py.runPython("_failure");
      const output = String(py.runPython("_out.getvalue()")).slice(0, 20000);
      self.postMessage({ id, output, need: need === undefined || need === null ? null : String(need), programError: need === undefined || need === null ? (failure === undefined || failure === null ? null : String(failure).slice(0, 4000)) : null });
      return;
    }
    await py.runPythonAsync("import sys, io\nsys.stdout = io.StringIO()\nsys.stderr = io.StringIO()");
    let crashed = null;
    try { await py.runPythonAsync(grader); } catch (err) { crashed = String(err && err.message || err).slice(0, 2000); }
    const report = String(py.runPython("sys.stdout.getvalue()"));
    self.postMessage({ id, report, crashed });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err).slice(0, 500) });
  }
};
