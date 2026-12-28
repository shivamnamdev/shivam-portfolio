// scripts/ci/nightly.mjs
// The nightly report of all Jenkins verifications (SCP-141, SCP-143, docs/architecture/local-jenkins.md section 9).
// Pure: takes what each job did (result, duration, its Playwright JSON report) and returns numbers and text. No I/O, unit tested
// (tests/unit/ci-nightly.spec.ts). The command line wrapper is scripts/ci/nightly-report.mjs.
import { summarize, formatDuration } from "./summary.mjs";

// "watch" (SCP-175) is the read-only check of the live addresses; the others run on the QA database.
export const NIGHTLY_JOBS = ["watch", "unit", "api", "db", "ui", "regression", "perf", "files", "prod-api", "prod-db", "prod-ui", "prod-regression"];
// The four production nights (SCP-180): while a run is armed, these jobs replace api, db, ui, regression and perf.
export const PROD_NIGHT_JOBS = ["watch", "unit", "prod-api", "prod-db", "prod-ui", "prod-regression", "files"];
export const QA_NIGHT_JOBS = ["watch", "unit", "api", "db", "ui", "regression", "perf", "files"];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// One job -> one row. `report` is the parsed Playwright JSON report of its last run, or null when it left none.
// `fresh` is false when that report is older than this nightly run (the job did not write one this time).
/** @returns {any} */
export function jobRow({ name, result = "NOT_RUN", durationMs = 0, url = "", report = /** @type {any} */ (null), fresh = true }) {
  const row = { name, result, durationMs, url, passed: 0, failed: 0, flaky: 0, skipped: 0, expectedFailures: 0, total: 0, failures: [], hasResults: false };
  if (!report || !fresh) return row;
  const s = summarize(report);
  const t = s.totals;
  Object.assign(row, {
    passed: t.passed, failed: t.failed, flaky: t.flaky, skipped: t.skipped + t.notRun, expectedFailures: t.expectedFailures,
    total: t.passed + t.failed + t.flaky + t.skipped + t.expectedFailures + t.notRun,
    failures: s.failures.map((f) => `${f.title} (${f.location})`), hasResults: true,
  });
  return row;
}

// A job is healthy when Jenkins says SUCCESS and no test failed.
export function rowHealthy(row) {
  return row.result === "SUCCESS" && row.failed === 0;
}

// previous: the object buildNightly returned the previous night (or null).
/** @returns {any} */
export function buildNightly({ rows, startedAt, previous = /** @type {any} */ (null) }) {
  const totals = rows.reduce((t, r) => {
    for (const k of ["passed", "failed", "flaky", "skipped", "expectedFailures", "total", "durationMs"]) t[k] += r[k];
    return t;
  }, { passed: 0, failed: 0, flaky: 0, skipped: 0, expectedFailures: 0, total: 0, durationMs: 0 });
  const unhealthy = rows.filter((r) => !rowHealthy(r)).map((r) => r.name);
  const prevRows = new Map((previous?.rows ?? []).map((r) => [r.name, r]));
  const changes = rows.map((r) => {
    const p = prevRows.get(r.name);
    const before = new Set(p?.failures ?? []);
    const now = new Set(r.failures);
    return {
      name: r.name,
      hasPrevious: !!p,
      newFailures: [...now].filter((f) => !before.has(f)),
      fixed: [...before].filter((f) => !now.has(f)),
      failedDelta: p ? r.failed - p.failed : null,
    };
  });
  return { startedAt, verdict: unhealthy.length === 0 ? "ALL PASSED" : "NEEDS ATTENTION", unhealthy, rows, totals, changes, hasPrevious: !!previous };
}

const signed = (n) => (n > 0 ? `+${n}` : String(n));

export function formatNightlyText(w) {
  const lines = [];
  lines.push(`==================== NIGHTLY REPORT (${w.startedAt}): ${w.verdict} ====================`);
  const head = ["Job", "Result", "Total", "Passed", "Failed", "Flaky", "Skipped", "Duration"];
  const body = w.rows.map((r) => [r.name, r.result, r.hasResults ? r.total : "-", r.hasResults ? r.passed : "-", r.hasResults ? r.failed : "-", r.hasResults ? r.flaky : "-", r.hasResults ? r.skipped : "-", formatDuration(r.durationMs)]);
  body.push(["ALL", w.verdict, w.totals.total, w.totals.passed, w.totals.failed, w.totals.flaky, w.totals.skipped, formatDuration(w.totals.durationMs)]);
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((b) => String(b[i]).length)));
  const fmt = (cells) => cells.map((c, i) => String(c).padEnd(widths[i])).join("  ");
  lines.push(fmt(head), widths.map((n) => "-".repeat(n)).join("  "), ...body.map(fmt));
  for (const r of w.rows) {
    if (r.failures.length) lines.push("", `Failures in ${r.name}:`, ...r.failures.map((f) => `  - ${f}`));
  }
  lines.push("", w.hasPrevious ? "Since the previous nightly run:" : "Since the previous nightly run: no earlier report to compare with.");
  if (w.hasPrevious) {
    for (const c of w.changes) {
      if (!c.hasPrevious) { lines.push(`  ${c.name}: not in the previous report`); continue; }
      const bits = [`failed ${signed(c.failedDelta)}`];
      if (c.newFailures.length) bits.push(`new failures: ${c.newFailures.length}`);
      if (c.fixed.length) bits.push(`fixed: ${c.fixed.length}`);
      lines.push(`  ${c.name}: ${bits.join(", ")}`);
    }
  }
  return lines.join("\n");
}

export function formatNightlyHtml(w) {
  const cell = (v) => `<td>${esc(v)}</td>`;
  const rows = w.rows.map((r) => `<tr class="${rowHealthy(r) ? "ok" : "bad"}"><td>${r.url ? `<a href="${esc(r.url)}">${esc(r.name)}</a>` : esc(r.name)}</td>${[r.result, r.hasResults ? r.total : "-", r.hasResults ? r.passed : "-", r.hasResults ? r.failed : "-", r.hasResults ? r.flaky : "-", r.hasResults ? r.skipped : "-", formatDuration(r.durationMs)].map(cell).join("")}</tr>`).join("\n");
  const fails = w.rows.filter((r) => r.failures.length).map((r) => `<h3>Failures in ${esc(r.name)}</h3><ul>${r.failures.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>`).join("\n");
  const changes = w.hasPrevious
    ? `<ul>${w.changes.map((c) => `<li>${esc(c.name)}: ${c.hasPrevious ? `failed ${esc(signed(c.failedDelta))}, new failures ${c.newFailures.length}, fixed ${c.fixed.length}` : "not in the previous report"}</li>`).join("")}</ul>`
    : "<p>No earlier nightly report to compare with.</p>";
  return `<!doctype html><html><head><meta charset="utf-8"><title>Nightly report ${esc(w.startedAt)}</title>
<style>body{font-family:system-ui,sans-serif;margin:24px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px 10px;text-align:left}tr.ok td:nth-child(2){color:#0a7d2c}tr.bad td:nth-child(2){color:#b00020;font-weight:bold}</style></head>
<body><h1>Nightly report: ${esc(w.verdict)}</h1><p>Run started ${esc(w.startedAt)}</p>
<table><tr><th>Job</th><th>Result</th><th>Total</th><th>Passed</th><th>Failed</th><th>Flaky</th><th>Skipped</th><th>Duration</th></tr>
${rows}
<tr><th>All jobs</th>${[w.verdict, w.totals.total, w.totals.passed, w.totals.failed, w.totals.flaky, w.totals.skipped, formatDuration(w.totals.durationMs)].map((v) => `<th>${esc(v)}</th>`).join("")}</tr></table>
${fails}<h2>Since the previous nightly run</h2>${changes}</body></html>`;
}

// "name|RESULT|durationMs|url" (the pipeline passes one per job) -> { name, result, durationMs, url }
export function parseJobArg(arg) {
  const [name, result, durationMs, ...url] = String(arg).split("|");
  if (!NIGHTLY_JOBS.includes(name)) throw new Error(`unknown job "${name}"`);
  return { name, result: result || "NOT_RUN", durationMs: Number(durationMs) || 0, url: url.join("|") };
}
