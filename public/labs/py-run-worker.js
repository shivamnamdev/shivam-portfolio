// public/labs/py-run-worker.js
// Open Labs "Run" in the learner's browser (lib/labs/browserRun.ts starts it). Runs the learner's code against the SAMPLE tests only,
// with the same grader script the server uses (lib/labs/pythonGrader.ts). A Web Worker, so an endless loop never freezes the page:
// the page ends the worker after its time limit and starts a new one. Nothing here is trusted: Submit is graded again on the server.
/* global importScripts, loadPyodide */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.25.0/full/";
importScripts(PYODIDE + "pyodide.js");
let ready = null;

self.onmessage = async (e) => {
  const { id, code, grader } = e.data || {};
  try {
    ready = ready || loadPyodide({ indexURL: PYODIDE });
    const py = await ready;
    py.globals.set("_exam_code", code);
    await py.runPythonAsync("import sys, io\nsys.stdout = io.StringIO()\nsys.stderr = io.StringIO()");
    let crashed = null;
    try { await py.runPythonAsync(grader); } catch (err) { crashed = String(err && err.message || err).slice(0, 2000); }
    const report = String(py.runPython("sys.stdout.getvalue()"));
    self.postMessage({ id, report, crashed });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err).slice(0, 500) });
  }
};
