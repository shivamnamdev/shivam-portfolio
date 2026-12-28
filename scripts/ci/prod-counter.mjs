#!/usr/bin/env node
// scripts/ci/prod-counter.mjs
// The counter of the four production nights (SCP-180). The file lives in the Jenkins home, never in the repo.
//   node scripts/ci/prod-counter.mjs arm <1-7>   the owner: allow that many nightly runs on the live address
//   node scripts/ci/prod-counter.mjs status      print what is left
//   node scripts/ci/prod-counter.mjs take        the nightly, before it starts: exit 0 and print the target line, or exit 3 (no runs left: a QA night)
//   node scripts/ci/prod-counter.mjs disarm      the owner: stop at once
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseState, armState, takeRun, windowOpen, targetLine } from "./prodRun.mjs";

export const counterFile = () => process.env.PROD_COUNTER_FILE ?? path.join(process.env.JENKINS_HOME ?? path.join(os.homedir(), ".jenkins"), "prod-runs.json");
export const readState = () => { try { return parseState(fs.readFileSync(counterFile(), "utf8")); } catch { return parseState(""); } };
const write = (s) => fs.writeFileSync(counterFile(), JSON.stringify(s) + "\n");

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, arg] = process.argv.slice(2);
  const state = readState();
  if (cmd === "arm") {
    const a = armState(arg);
    if (!a.ok) { console.error(a.reason); process.exit(2); }
    write(a.state);
    console.log(`armed: ${a.state.left} production nightly runs`);
  } else if (cmd === "status") {
    console.log(`left ${state.left} of ${state.total}; window ${windowOpen(state, Date.now()) ? "open" : "closed"}`);
  } else if (cmd === "take") {
    const t = takeRun(state, Date.now());
    if (!t.ok) { console.log("QA night: no production runs left"); process.exit(3); }
    write(t.state);
    console.log(targetLine(t.run, t.of));
  } else if (cmd === "disarm") {
    write({ left: 0, total: state.total, activeUntil: 0 });
    console.log("disarmed: no production runs left");
  } else {
    console.error("Usage: node scripts/ci/prod-counter.mjs <arm N|status|take|disarm>");
    process.exit(2);
  }
}
