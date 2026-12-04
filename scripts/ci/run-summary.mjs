#!/usr/bin/env node
// scripts/ci/run-summary.mjs
// Prints the run summary table at the end of a Jenkins test job (SCP-135).
//   node scripts/ci/run-summary.mjs [results.json] [--suite <name>]
// Always exits 0: the summary informs, the Playwright exit code decides the build.
import fs from "node:fs";
import { summarize, formatSummary } from "./summary.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--suite");
const suite = at >= 0 ? args[at + 1] ?? "" : "";
const file = args.find((a, i) => !a.startsWith("--") && !(at >= 0 && i === at + 1)) ?? "test-results/results.json";

let report;
try {
  report = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (e) {
  console.log(`RUN SUMMARY: no readable results at ${file} (${e.code ?? e.name}); the run may have stopped before Playwright wrote its report.`);
  process.exit(0);
}
console.log(formatSummary(summarize(report), { suite }));
