#!/usr/bin/env node
// scripts/ci/run-suite.mjs
// Runs one test suite the way a Jenkins pipeline does, so a human and Jenkins run exactly the same command.
//   node scripts/ci/run-suite.mjs <unit|api|db|ui|regression|perf|perf-prod> [--dry-run]
// Exit codes: the Playwright exit code; 1 the QA guard refused (nothing was run); 2 bad usage. Never prints a key or a URL.
import { spawnSync } from "node:child_process";
import { SUITE_NAMES, buildInvocation, checkQaGuard, keepAwake } from "./suites.mjs";

const args = process.argv.slice(2);
const dry = args.includes("--dry-run");
const suite = args.find((a) => !a.startsWith("--"));
if (!suite || !SUITE_NAMES.includes(suite)) {
  console.error(`Usage: node scripts/ci/run-suite.mjs <${SUITE_NAMES.join("|")}> [--dry-run]`);
  process.exit(2);
}
const guard = checkQaGuard(suite, process.env);
if (!guard.ok) { console.error(`Refused: ${guard.reason}.`); process.exit(1); }

const { command, args: cmdArgs, env } = keepAwake(buildInvocation(suite));
console.log(`suite: ${suite}\nnode: ${process.version}\ncommand: ${command} ${cmdArgs.join(" ")}\nfixed env: ${Object.keys(env).join(", ")}`);
if (dry) process.exit(0);
const r = spawnSync(command, cmdArgs, { stdio: "inherit", env: { ...process.env, ...env } });
process.exit(r.status ?? 1);
