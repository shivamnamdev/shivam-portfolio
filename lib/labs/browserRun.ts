// lib/labs/browserRun.ts
// Browser only. "Test samples" for Python labs: the learner's code against the sample tests, in public/labs/py-run-worker.js (Pyodide).
// Same grader as the server (./pythonGrader.ts), so Test samples and Submit agree on the samples. "Run" (runProgram) runs the program on its
// own, one pass at a time, for ./interactiveRun.ts. The worker is ended after the time limit.
import { buildPythonGrader, parsePythonReport } from "./pythonGrader";
import type { ProgramRun } from "./interactiveRun";
import type { CheckResult, FileMap, PythonCheck } from "./types";

export const RUN_TIME_LIMIT_MS = 20_000;
const FIRST_LOAD_EXTRA_MS = 40_000;   // the first Run also downloads Python (about 10 MB)

export type BrowserRun = { status: "ok"; results: CheckResult[] } | { status: "timeout" } | { status: "error"; message: string };

let worker: Worker | null = null;
let warm = false;
let seq = 0;

function getWorker(): Worker {
  if (!worker) { worker = new Worker("/labs/py-run-worker.js"); warm = false; }
  return worker;
}

// Sends one job to the worker; `read` turns its answer into the result. The worker is ended when the job runs past the time limit.
function job<R>(payload: Record<string, unknown>, read: (m: Record<string, unknown>) => R | { status: "error"; message: string }): Promise<R | { status: "timeout" } | { status: "error"; message: string }> {
  const w = getWorker();
  const id = ++seq;
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: R | { status: "timeout" } | { status: "error"; message: string }) => { if (done) return; done = true; clearTimeout(timer); w.removeEventListener("message", onMessage); resolve(r); };
    const timer = setTimeout(() => { w.terminate(); if (worker === w) worker = null; finish({ status: "timeout" }); }, RUN_TIME_LIMIT_MS + (warm ? 0 : FIRST_LOAD_EXTRA_MS));
    const onMessage = (e: MessageEvent) => {
      const m = e.data as Record<string, unknown>;
      if (m.id !== id) return;
      warm = true;
      if (m.error) return finish({ status: "error", message: "Python could not start in this browser. Check your connection and try again" });
      finish(read(m));
    };
    w.addEventListener("message", onMessage);
    w.postMessage({ id, ...payload });
  });
}

export function runSamples(code: string, samples: PythonCheck[], files?: FileMap): Promise<BrowserRun> {
  const nonce = crypto.randomUUID();
  const grader = buildPythonGrader(samples, nonce, files);
  return job<BrowserRun>({ code, grader }, (m) => {
    const results = parsePythonReport(String(m.report ?? ""), nonce);
    if (!results) return { status: "error", message: "Your program stopped the test run. Check it for errors" };
    return { status: "ok", results: samples.map((c) => results.find((r) => r.id === c.id) ?? { id: c.id, pass: false }) };
  });
}

// One pass of the program with the answers so far (the worker answers input() from them, in order, and says when one more is needed).
export function runProgram(code: string, answers: string[], files?: FileMap): Promise<ProgramRun> {
  return job<ProgramRun>({ mode: "run", code, answers, files: files ?? {} }, (m) => ({
    status: "ok", output: String(m.output ?? ""), need: typeof m.need === "string" ? m.need : null, error: typeof m.programError === "string" ? m.programError : null,
  })) as Promise<ProgramRun>;
}
