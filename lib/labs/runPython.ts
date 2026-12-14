// lib/labs/runPython.ts
// Server only. Runs Python code against Python checks inside the same sandbox as the exams (empty environment, no network, time limit).
import { randomUUID } from "node:crypto";
import { runExam } from "../runExam";
import { buildPythonGrader, parsePythonReport } from "./pythonGrader";
import type { CheckResult, FileMap, PythonCheck } from "./types";

export type PythonRun = { status: "ok"; results: CheckResult[] } | { status: "timeout" } | { status: "error" };

export async function runPythonChecks(code: string, checks: PythonCheck[], files?: FileMap): Promise<PythonRun> {
  const nonce = randomUUID();
  const run = await runExam({ code, inputs: [], grader: buildPythonGrader(checks, nonce, files) });
  if (run.status !== "ok") return { status: run.status };
  const results = parsePythonReport(run.report, nonce);
  if (!results) return { status: "error" };
  // one result per check, in the order of the checks; a missing one counts as failed
  return { status: "ok", results: checks.map((c) => results.find((r) => r.id === c.id) ?? { id: c.id, pass: false }) };
}
