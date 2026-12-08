// lib/labs/importRun.ts
// Server only. Runs an imported solution once with no input in the exam sandbox, for the import (app/api/admin/v1/import/labs).
// Returns what it printed and, when it stopped with an error, the error and the top-level statement that raised it (withErrorLines).
import { runPythonChecks } from "./runPython";
import { readErrorLines, withErrorLines, type SolutionRun } from "./importLabs";
import type { PythonCheck } from "./types";

export async function runSolutionOnce(code: string): Promise<SolutionRun> {
  const probe: PythonCheck = { id: "o", name: "output", visibility: "sample", kind: "stdout", stdin: "", expected: "", compare: "exact" };
  const run = await runPythonChecks(withErrorLines(code), [probe]);
  if (run.status === "timeout") return { output: "", failed: "it ran longer than 20 seconds" };
  if (run.status === "error") return { output: "", failed: "it could not be run" };
  const actual = run.results[0]?.actual ?? "";
  const err = /\n?\[([A-Za-z]*(?:Error|Exception|Exit|Interrupt)[^\]]*)\]$/.exec(actual);
  const { output, range } = readErrorLines(err ? actual.slice(0, err.index) : actual);
  return err ? { output, failed: err[1], range } : { output };
}
