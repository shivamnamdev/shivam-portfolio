// scripts/ci/suites.mjs
// What each Jenkins pipeline runs (docs/architecture/local-jenkins.md). Pure: no I/O, no process access, unit tested.
// A suite is a name, the Playwright arguments, and whether it touches the QA database (and so needs the QA guard).

export const FIXED_ENV = Object.freeze({ PORT: "3100", E2E_SEED_PERSONAS: "1", NEXT_PUBLIC_QA_FIXTURES: "1" });

const COMMON = ["--project=chromium", "--workers=1", "--retries=0"];
// tests/prod is never listed here: those specs need a saved sign-in session and are not for Jenkins. The one suite that touches the live site is `watch` (no session, read-only).
const QA_PATHS = ["tests/unit", "tests/api", "tests/db", "tests/ui"];

export const SUITES = Object.freeze({
  // no dev server: the unit specs are pure, and a server cannot start in the unit job (it has no Clerk keys)
  unit:       { args: ["tests/unit", ...COMMON], usesDatabase: false, env: { PW_NO_WEBSERVER: "1" } },
  api:        { args: ["tests/api", ...COMMON], usesDatabase: true },
  db:         { args: ["tests/db", ...COMMON], usesDatabase: true },
  ui:         { args: ["tests/ui", ...COMMON], usesDatabase: true },
  // the cases that only mean something with the PORTAL_* flags on files: the nightly runs the other jobs in database mode (SCP-148)
  files:      { args: ["tests/api", "tests/ui", "--grep", "@files-mode", ...COMMON], usesDatabase: true },
  regression: { args: [...QA_PATHS, "--grep", "@regression", ...COMMON], usesDatabase: true },
  perf:       { args: ["tests/perf/perf-budgets.spec.ts", ...COMMON], usesDatabase: true },
  // the production-build cases: the Jenkinsfile builds and starts `next start` on 3101 first (see tests/perf/perf-production.spec.ts); Playwright must not start a second server on that port
  // read-only checks of the live addresses, no database and no server (docs/architecture/prod-watch.md); its own config, so the main one never runs tests/watch
  watch:      { args: ["--config", "playwright.watch.config.ts", "tests/watch", ...COMMON], usesDatabase: false },
  "perf-prod": { args: ["tests/perf/perf-production.spec.ts", ...COMMON], usesDatabase: true, env: { PORT: "3101", PERF_PRODUCTION: "1", PERF_SCALE: "0.4", PW_NO_WEBSERVER: "1" } },
});

export const SUITE_NAMES = Object.keys(SUITES);

const trimUrl = (u) => String(u ?? "").trim().replace(/\/+$/, "").toLowerCase();

// Refuses to run against anything but the QA project. Returns { ok, reason }; the reason never contains a URL or a key.
export function checkQaGuard(suite, env) {
  const s = SUITES[suite];
  if (!s) return { ok: false, reason: `unknown suite "${suite}"` };
  if (env.PROD_URL) return { ok: false, reason: "PROD_URL is set: that switches Playwright to the production specs, which Jenkins never runs" };
  if (env.RUN_TARGET_URL) return { ok: false, reason: "RUN_TARGET_URL is set: a QA run never points at another address (production runs go through the production guard, SCP-180)" };
  if (!s.usesDatabase) return { ok: true, reason: "" };
  const expected = trimUrl(env.EXPECTED_QA_SUPABASE_URL), actual = trimUrl(env.NEXT_PUBLIC_SUPABASE_URL);
  if (!expected) return { ok: false, reason: "EXPECTED_QA_SUPABASE_URL is not set (the Jenkins credential naming the QA project)" };
  if (!actual) return { ok: false, reason: "NEXT_PUBLIC_SUPABASE_URL is not set" };
  if (expected !== actual) return { ok: false, reason: "NEXT_PUBLIC_SUPABASE_URL is not the QA project named in EXPECTED_QA_SUPABASE_URL" };
  return { ok: true, reason: "" };
}

// The command to run for a suite: { command, args, env } where env holds only the fixed test variables (the caller merges it over its own).
export function buildInvocation(suite) {
  const s = SUITES[suite];
  if (!s) throw new Error(`unknown suite "${suite}". Known: ${SUITE_NAMES.join(", ")}`);
  return { command: "npx", args: ["playwright", "test", ...s.args], env: { ...FIXED_ENV, ...(s.env ?? {}) } };
}

// On macOS the machine must not sleep or turn its display off during a run: Chromium then fails with net::ERR_NETWORK_IO_SUSPENDED (SCP-130).
// `caffeinate -dims` holds the display, idle, disk and system sleep assertions for as long as the wrapped command runs.
export function keepAwake(invocation, platform = process.platform) {
  if (platform !== "darwin") return invocation;
  return { ...invocation, command: "caffeinate", args: ["-dims", invocation.command, ...invocation.args] };
}
