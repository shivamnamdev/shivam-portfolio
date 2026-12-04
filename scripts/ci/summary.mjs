// scripts/ci/summary.mjs
// The run summary printed at the end of every Jenkins test job (SCP-135, docs/architecture/local-jenkins.md).
// Pure: takes the parsed Playwright JSON report and returns numbers and text. No I/O, unit tested (tests/unit/ci-run-summary.spec.ts).

const ANSI = /\u001b\[[0-9;]*m/g;

// One Playwright test entry -> the bucket it is counted in.
//   passed            ran and passed as expected
//   expectedFailures  marked test.fail() and failed as expected
//   failed            unexpected result (a failure, or a test.fail() test that passed)
//   flaky             failed first, passed on a retry
//   skipped           skipped on purpose (test.skip, fixme)
//   notRun            never started (the run stopped first)
export function classify(test) {
  const results = test.results ?? [];
  if (test.status === "unexpected") return "failed";
  if (test.status === "flaky") return "flaky";
  if (test.status === "skipped") return results.length === 0 && test.expectedStatus !== "skipped" ? "notRun" : "skipped";
  if (test.status === "expected") return test.expectedStatus === "failed" ? "expectedFailures" : "passed";
  return "notRun";
}

// The folder of a spec file relative to tests/ ("ui/admin", "api"); files at the top level are their own area.
export function areaOf(file) {
  const parts = String(file ?? "").split("/").filter(Boolean);
  return parts.length > 1 ? parts.slice(0, -1).join("/") : parts[0] ?? "(unknown)";
}

// The first readable line of the last error of a test.
export function firstErrorLine(test) {
  const results = test.results ?? [];
  const last = results[results.length - 1];
  const msg = last?.error?.message ?? last?.errors?.[0]?.message ?? "";
  if (!msg && classify(test) === "failed" && test.expectedStatus === "failed") return "expected to fail, but passed";
  const line = msg.replace(ANSI, "").split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  return line.length > 160 ? line.slice(0, 157) + "..." : line;
}

// Every test of the report: suites nest (file, then describe blocks), specs hold one test per project.
function* walk(suites, file) {
  for (const s of suites ?? []) {
    const f = s.file ?? file;
    for (const spec of s.specs ?? []) {
      for (const test of spec.tests ?? []) yield { spec, test, file: spec.file ?? f };
    }
    yield* walk(s.suites, f);
  }
}

export function summarize(report, { slowest = 5 } = {}) {
  const totals = { passed: 0, failed: 0, flaky: 0, skipped: 0, expectedFailures: 0, notRun: 0, durationMs: Math.round(report?.stats?.duration ?? 0) };
  const areas = new Map();
  const failures = [];
  const timed = [];
  for (const { spec, test, file } of walk(report?.suites)) {
    const bucket = classify(test);
    totals[bucket] += 1;
    const area = areaOf(file);
    if (!areas.has(area)) areas.set(area, { area, passed: 0, failed: 0, flaky: 0, skipped: 0 });
    const row = areas.get(area);
    if (bucket === "passed" || bucket === "expectedFailures") row.passed += 1;
    else if (bucket === "notRun") row.skipped += 1;
    else row[bucket] += 1;
    const location = `${file}:${spec.line ?? 0}`;
    if (bucket === "failed" || bucket === "flaky") failures.push({ title: spec.title, location, error: bucket === "flaky" ? "flaky: passed on a retry" : firstErrorLine(test) });
    const durationMs = (test.results ?? []).reduce((n, r) => n + (r.duration ?? 0), 0);
    if (durationMs > 0) timed.push({ title: spec.title, location, durationMs });
  }
  timed.sort((a, b) => b.durationMs - a.durationMs);
  return {
    totals,
    areas: [...areas.values()].sort((a, b) => a.area.localeCompare(b.area)),
    failures,
    slowest: timed.slice(0, slowest),
  };
}

export function formatDuration(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

const cut = (t, n) => (t.length > n ? t.slice(0, n - 3) + "..." : t);

function table(headers, rows) {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  const line = (cells) => "| " + cells.map((c, i) => (typeof c === "number" ? String(c).padStart(widths[i]) : String(c).padEnd(widths[i]))).join(" | ") + " |";
  const rule = "|" + widths.map((w) => "-".repeat(w + 2)).join("|") + "|";
  return [line(headers), rule, ...rows.map(line)].join("\n");
}

export function formatSummary(summary, { suite = "" } = {}) {
  const t = summary.totals;
  const total = t.passed + t.failed + t.flaky + t.skipped + t.expectedFailures + t.notRun;
  const verdict = t.failed > 0 ? "FAILED" : "PASSED";
  const out = [];
  out.push(`==================== RUN SUMMARY${suite ? ` (${suite})` : ""}: ${verdict} ====================`);
  out.push(table(
    ["Total", "Passed", "Failed", "Flaky", "Skipped", "Expected failures", "Did not run", "Duration"],
    [[total, t.passed, t.failed, t.flaky, t.skipped, t.expectedFailures, t.notRun, formatDuration(t.durationMs)]],
  ));
  if (summary.areas.length > 0) {
    out.push("", "By area:");
    out.push(table(["Area", "Passed", "Failed", "Flaky", "Skipped"], summary.areas.map((a) => [a.area, a.passed, a.failed, a.flaky, a.skipped])));
  }
  out.push("", summary.failures.length > 0 ? `Failed and flaky (${summary.failures.length}):` : "Failed and flaky: none");
  summary.failures.forEach((f, i) => {
    out.push(`  ${i + 1}. ${cut(f.title, 140)}`);
    out.push(`     ${f.location}`);
    if (f.error) out.push(`     ${f.error}`);
  });
  if (summary.slowest.length > 0) {
    out.push("", "Slowest tests:");
    out.push(table(["Time", "Test"], summary.slowest.map((s) => [formatDuration(s.durationMs), cut(s.title, 110)])));
  }
  out.push("=".repeat(70));
  return out.join("\n");
}
