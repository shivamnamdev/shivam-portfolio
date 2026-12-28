// scripts/ci/prodRun.mjs
// The strict rule of the four production nights (docs/architecture/prod-runs-four-nights.md, SCP-180).
// Pure: no I/O, no process access, unit tested (tests/unit/ci-prod-run.spec.ts). The counter file is read and written by prod-counter.mjs.
//
// State: { left, total, activeUntil }
//   left         production nights still allowed (the nightly takes one each night, before it starts)
//   total        how many were armed ("run 2 of 4")
//   activeUntil  ms since 1970: the night that took a run may run production jobs until then
// Anything unreadable is read as "no runs left": the rule fails closed.

export const PROD_HOST = "academy.shivamnamdev.com";
export const PROD_BASE_URL = `https://${PROD_HOST}`;
export const PROD_SUITES = Object.freeze(["api", "db", "ui", "regression"]);   // perf is excluded by the owner; unit and files need no production
export const WINDOW_MS = 8 * 60 * 60 * 1000;                                  // a nightly takes about 3.5 hours
export const MAX_ARMED = 7;

const CLOSED = Object.freeze({ left: 0, total: 0, activeUntil: 0 });

export function parseState(text) {
  try {
    const s = JSON.parse(String(text));
    const ok = (n) => Number.isInteger(n) && n >= 0;
    if (!ok(s?.left) || !ok(s?.total) || !ok(s?.activeUntil) || s.left > s.total || s.total > MAX_ARMED) return { ...CLOSED };
    return { left: s.left, total: s.total, activeUntil: s.activeUntil };
  } catch {
    return { ...CLOSED };
  }
}

// The owner arms N nights (1 to MAX_ARMED). Returns { ok, state, reason }.
export function armState(n) {
  const count = typeof n === "string" && /^\d+$/.test(n) ? Number(n) : n;
  if (!Number.isInteger(count) || count < 1 || count > MAX_ARMED) return { ok: false, state: { ...CLOSED }, reason: `arm a whole number of nights from 1 to ${MAX_ARMED}` };
  return { ok: true, state: { left: count, total: count, activeUntil: 0 }, reason: "" };
}

// The nightly takes one run before it starts. Returns { ok, run, of, state, reason }; with no runs left nothing changes and the night is a QA night.
export function takeRun(state, now) {
  if (!(state.left > 0)) return { ok: false, run: 0, of: state.total, state, reason: "no production runs left" };
  const next = { left: state.left - 1, total: state.total, activeUntil: now + WINDOW_MS };
  return { ok: true, run: state.total - state.left + 1, of: state.total, state: next, reason: "" };
}

export const windowOpen = (state, now) => state.activeUntil > now;

// Refuses to run a production job unless a nightly took a run (window open), the suite is one of the four, and no QA setting is mixed in.
// The reason never contains a URL or a key.
export function checkProdGuard(suite, env, state, now) {
  if (!PROD_SUITES.includes(suite)) return { ok: false, reason: `suite "${suite}" does not run against production (allowed: ${PROD_SUITES.join(", ")})` };
  if (env.PROD_URL) return { ok: false, reason: "PROD_URL is set: that switches Playwright to the production phone specs" };
  if (env.RUN_TARGET_URL && env.RUN_TARGET_URL !== PROD_BASE_URL) return { ok: false, reason: "RUN_TARGET_URL is not the academy address" };
  if (!windowOpen(state, now)) return { ok: false, reason: "no production night is active: the nightly takes a run first (node scripts/ci/prod-counter.mjs status)" };
  if (!String(env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim()) return { ok: false, reason: "NEXT_PUBLIC_SUPABASE_URL is not set" };
  const qa = String(env.EXPECTED_QA_SUPABASE_URL ?? "").trim().replace(/\/+$/, "").toLowerCase();
  if (qa && qa === String(env.NEXT_PUBLIC_SUPABASE_URL).trim().replace(/\/+$/, "").toLowerCase()) return { ok: false, reason: "the database is the QA project, not production" };
  return { ok: true, reason: "" };
}

// What a production invocation adds: the address is fixed here, never read from the environment, and no local server starts.
export const prodEnv = () => ({ RUN_TARGET_URL: PROD_BASE_URL, PW_NO_WEBSERVER: "1" });

// The first line of every production console and report.
export const targetLine = (run, of) => `TARGET: production, ${PROD_HOST}, run ${run} of ${of}`;
