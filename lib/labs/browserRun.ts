// lib/labs/browserRun.ts
// Browser only. "Run" for Python labs: the learner's code against the sample tests, in public/labs/py-run-worker.js (Pyodide).
// Same grader as the server (./pythonGrader.ts), so Run and Submit agree on the samples. The worker is ended after the time limit.
import { buildPythonGrader, parsePythonReport } from "./pythonGrader";
import type { CheckResult, PythonCheck } from "./types";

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

export function runSamples(code: string, samples: PythonCheck[]): Promise<BrowserRun> {
  const nonce = crypto.randomUUID();
  const grader = buildPythonGrader(samples, nonce);
  const w = getWorker();
  const id = ++seq;
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: BrowserRun) => { if (done) return; done = true; clearTimeout(timer); w.removeEventListener("message", onMessage); resolve(r); };
    const timer = setTimeout(() => { w.terminate(); if (worker === w) worker = null; finish({ status: "timeout" }); }, RUN_TIME_LIMIT_MS + (warm ? 0 : FIRST_LOAD_EXTRA_MS));
    const onMessage = (e: MessageEvent) => {
      const m = e.data as { id: number; report?: string; error?: string };
      if (m.id !== id) return;
      warm = true;
      if (m.error) return finish({ status: "error", message: "Python could not start in this browser. Check your connection and try again" });
      const results = parsePythonReport(m.report ?? "", nonce);
      if (!results) return finish({ status: "error", message: "Your program stopped the test run. Check it for errors" });
      finish({ status: "ok", results: samples.map((c) => results.find((r) => r.id === c.id) ?? { id: c.id, pass: false }) });
    };
    w.addEventListener("message", onMessage);
    w.postMessage({ id, code, grader });
  });
}
