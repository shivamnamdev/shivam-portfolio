#!/usr/bin/env node
// scripts/ci/weekly-report.mjs
// Builds the weekly report of all Jenkins jobs (SCP-141). Called by jenkins/Jenkinsfile.weekly after the six jobs ran.
//   node scripts/ci/weekly-report.mjs --started <ISO time> --build <number> --job "unit|SUCCESS|12345|http://..." ... [--jenkins-home <dir>] [--out <dir>]
// Reads each job's last Playwright JSON report from its workspace (<home>/workspace/shivam-<job>/test-results/results.json) and the previous weekly
// report from this job's earlier builds. Writes weekly-report.html and weekly-report.json to --out and prints the text table. Always exits 0.
import fs from "node:fs";
import path from "node:path";
import { buildWeekly, formatWeeklyHtml, formatWeeklyText, jobRow, parseJobArg } from "./weekly.mjs";

const args = process.argv.slice(2);
const all = (flag) => args.flatMap((a, i) => (a === flag ? [args[i + 1]] : []));
const one = (flag, d) => all(flag)[0] ?? d;
const home = one("--jenkins-home", process.env.JENKINS_HOME ?? path.join(process.env.HOME ?? "", ".jenkins"));
const out = one("--out", "weekly-report");
const started = one("--started", new Date().toISOString());
const build = Number(one("--build", "0"));

const rows = all("--job").map(parseJobArg).map((j) => {
  const file = path.join(home, "workspace", `shivam-${j.name}`, "test-results", "results.json");
  let report = null;
  let fresh = false;
  try {
    report = JSON.parse(fs.readFileSync(file, "utf8"));
    fresh = fs.statSync(file).mtimeMs >= Date.parse(started);
  } catch { /* no report: the row shows the Jenkins result only */ }
  return jobRow({ ...j, report, fresh });
});

// The newest earlier weekly build that archived a report.
let previous = null;
const buildsDir = path.join(home, "jobs", "shivam-weekly", "builds");
try {
  const earlier = fs.readdirSync(buildsDir).filter((d) => /^\d+$/.test(d) && Number(d) < build).sort((a, b) => Number(b) - Number(a));
  for (const d of earlier) {
    const f = path.join(buildsDir, d, "archive", "weekly-report", "weekly-report.json");
    if (fs.existsSync(f)) { previous = JSON.parse(fs.readFileSync(f, "utf8")); break; }
  }
} catch { /* first run */ }

const weekly = buildWeekly({ rows, startedAt: started, previous });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "weekly-report.json"), JSON.stringify(weekly, null, 2));
fs.writeFileSync(path.join(out, "weekly-report.html"), formatWeeklyHtml(weekly));
fs.writeFileSync(path.join(out, "index.html"), formatWeeklyHtml(weekly));
console.log(formatWeeklyText(weekly));
