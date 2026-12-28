import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  PROD_HOST, PROD_BASE_URL, PROD_SUITES, WINDOW_MS, MAX_ARMED,
  parseState, armState, takeRun, windowOpen, checkProdGuard, prodEnv, targetLine,
} from '../../scripts/ci/prodRun.mjs';
import { checkQaGuard } from '../../scripts/ci/suites.mjs';
import { PROD_NIGHT_JOBS, QA_NIGHT_JOBS, NIGHTLY_JOBS } from '../../scripts/ci/nightly.mjs';
import { siteBase } from '../support/site';

// Unit level: the strict rule of the four production nights (docs/architecture/prod-runs-four-nights.md, SCP-180). No browser, no network.
const NOW = Date.parse('2026-12-30T19:07:00Z');
const open = { left: 3, total: 4, activeUntil: NOW + 1000 };
const prodEnvVars = (o: Record<string, string> = {}) => ({ NEXT_PUBLIC_SUPABASE_URL: 'https://prod-project.supabase.co', ...o });
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'prodrun-')), 'prod-runs.json');
const cli = (args: string[], file: string, extra: Record<string, string> = {}) =>
  spawnSync('node', ['scripts/ci/prod-counter.mjs', ...args], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', PROD_COUNTER_FILE: file, ...extra } as unknown as NodeJS.ProcessEnv });

test.describe('ci prod run @unit', () => {
  test('[PRODRUN-UNIT-001] the target is the academy address and four suites; perf and unit are not among them', () => {
    expect(PROD_HOST).toBe('academy.shivamnamdev.com');
    expect(PROD_BASE_URL).toBe('https://academy.shivamnamdev.com');
    expect([...PROD_SUITES]).toEqual(['api', 'db', 'ui', 'regression']);
    expect(prodEnv()).toEqual({ RUN_TARGET_URL: 'https://academy.shivamnamdev.com', PW_NO_WEBSERVER: '1' });
  });

  test('[PRODRUN-UNIT-002] state that cannot be read, is negative, is not whole or claims more left than armed reads as "no runs left"', () => {
    for (const bad of ['', 'nope', '{}', '{"left":-1,"total":4,"activeUntil":0}', '{"left":1.5,"total":4,"activeUntil":0}', '{"left":5,"total":4,"activeUntil":0}', `{"left":1,"total":${MAX_ARMED + 1},"activeUntil":0}`, '{"left":"3","total":4,"activeUntil":0}'])
      expect(parseState(bad)).toEqual({ left: 0, total: 0, activeUntil: 0 });
    expect(parseState('{"left":3,"total":4,"activeUntil":12}')).toEqual({ left: 3, total: 4, activeUntil: 12 });
  });

  test('[PRODRUN-UNIT-003] arming accepts 1 to 7 whole nights and refuses 0, 8, a fraction and text', () => {
    expect(armState(4)).toEqual({ ok: true, state: { left: 4, total: 4, activeUntil: 0 }, reason: '' });
    expect(armState('4').state.left).toBe(4);
    expect(armState(1).ok).toBe(true);
    expect(armState(MAX_ARMED).ok).toBe(true);
    for (const bad of [0, MAX_ARMED + 1, 2.5, -1, 'four', '', undefined, '4 nights']) expect(armState(bad as never).ok, String(bad)).toBe(false);
  });

  test('[PRODRUN-UNIT-004] taking a run counts 1 of 4 up to 4 of 4, opens an 8 hour window, and with none left changes nothing', () => {
    let s = armState(4).state;
    for (let run = 1; run <= 4; run++) {
      const t = takeRun(s, NOW);
      expect(t.ok).toBe(true);
      expect([t.run, t.of]).toEqual([run, 4]);
      expect(t.state.left).toBe(4 - run);
      expect(t.state.activeUntil).toBe(NOW + WINDOW_MS);
      s = t.state;
    }
    const none = takeRun(s, NOW + 1);
    expect(none.ok).toBe(false);
    expect(none.reason).toContain('no production runs left');
    expect(none.state).toEqual(s);
    expect(targetLine(2, 4)).toBe('TARGET: production, academy.shivamnamdev.com, run 2 of 4');
  });

  test('[PRODRUN-UNIT-005] the window is open only while activeUntil is in the future', () => {
    expect(windowOpen({ left: 0, total: 4, activeUntil: NOW + 1 }, NOW)).toBe(true);
    expect(windowOpen({ left: 0, total: 4, activeUntil: NOW }, NOW)).toBe(false);
    expect(windowOpen(parseState(''), NOW)).toBe(false);
  });

  test('[PRODRUN-UNIT-006] the production guard passes for the four suites while the window is open', () => {
    for (const suite of PROD_SUITES) expect(checkProdGuard(suite, prodEnvVars(), open, NOW).ok, suite).toBe(true);
    expect(checkProdGuard('api', prodEnvVars({ RUN_TARGET_URL: PROD_BASE_URL }), open, NOW).ok).toBe(true);
  });

  test('[PRODRUN-UNIT-007] the production guard refuses perf, unit, files and unknown suites, a closed window, PROD_URL, another address and the QA database, naming no URL', () => {
    for (const suite of ['perf', 'perf-prod', 'unit', 'files', 'watch', 'nonsense']) expect(checkProdGuard(suite, prodEnvVars(), open, NOW).ok, suite).toBe(false);
    expect(checkProdGuard('api', prodEnvVars(), { left: 0, total: 4, activeUntil: 0 }, NOW).ok).toBe(false);
    expect(checkProdGuard('api', prodEnvVars(), { left: 2, total: 4, activeUntil: NOW - 1 }, NOW).ok).toBe(false);
    expect(checkProdGuard('api', prodEnvVars({ PROD_URL: 'https://www.shivamnamdev.com' }), open, NOW).ok).toBe(false);
    expect(checkProdGuard('api', prodEnvVars({ RUN_TARGET_URL: 'https://www.shivamnamdev.com' }), open, NOW).ok).toBe(false);
    expect(checkProdGuard('api', {}, open, NOW).ok).toBe(false);
    const qa = 'https://qa-project.supabase.co';
    const mixed = checkProdGuard('db', { NEXT_PUBLIC_SUPABASE_URL: qa.toUpperCase() + '/', EXPECTED_QA_SUPABASE_URL: qa }, open, NOW);
    expect(mixed.ok).toBe(false);
    for (const r of [mixed.reason, checkProdGuard('api', prodEnvVars({ RUN_TARGET_URL: 'https://www.shivamnamdev.com' }), open, NOW).reason]) expect(r).not.toMatch(/https?:\/\//);
  });

  test('[PRODRUN-UNIT-008] a QA run refuses RUN_TARGET_URL, so only the production path can point a suite at another address', () => {
    const qa = 'https://qa-project.supabase.co';
    expect(checkQaGuard('api', { EXPECTED_QA_SUPABASE_URL: qa, NEXT_PUBLIC_SUPABASE_URL: qa }).ok).toBe(true);
    expect(checkQaGuard('api', { EXPECTED_QA_SUPABASE_URL: qa, NEXT_PUBLIC_SUPABASE_URL: qa, RUN_TARGET_URL: PROD_BASE_URL }).ok).toBe(false);
    expect(checkQaGuard('unit', { RUN_TARGET_URL: PROD_BASE_URL }).ok).toBe(false);
  });

  test('[PRODRUN-UNIT-009] the counter command: arm, take four nights in order, then exit 3; disarm stops at once; status never changes the count', () => {
    const f = tmp();
    expect(cli(['take'], f).status).toBe(3);                       // no file: a QA night
    expect(cli(['arm', '4'], f).status).toBe(0);
    expect(cli(['status'], f).stdout).toContain('left 4 of 4');
    expect(cli(['status'], f).stdout).toContain('left 4 of 4');
    for (let run = 1; run <= 4; run++) {
      const t = cli(['take'], f);
      expect(t.status).toBe(0);
      expect(t.stdout.trim()).toBe(`TARGET: production, academy.shivamnamdev.com, run ${run} of 4`);
    }
    expect(cli(['take'], f).status).toBe(3);                       // the fifth night is a QA night
    expect(cli(['arm', '9'], f).status).toBe(2);
    expect(cli(['arm', '2'], f).status).toBe(0);
    expect(cli(['take'], f).status).toBe(0);
    expect(cli(['disarm'], f).status).toBe(0);
    expect(cli(['take'], f).status).toBe(3);
    expect(cli(['nonsense'], f).status).toBe(2);
    fs.writeFileSync(f, 'garbage');
    expect(cli(['take'], f).status).toBe(3);                       // an unreadable file fails closed
  });

  test('[PRODRUN-UNIT-010] the runner: RUN_TARGET=production is refused without an open window, runs with one and prints the target without a key or the database address', () => {
    const f = tmp();
    const run = (e: Record<string, string>) => spawnSync('node', ['scripts/ci/run-suite.mjs', 'api', '--dry-run'], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', PROD_COUNTER_FILE: f, RUN_TARGET: 'production', ...prodEnvVars(), ...e } as unknown as NodeJS.ProcessEnv });
    const closed = run({});
    expect(closed.status).toBe(1);
    expect(closed.stderr).toContain('Refused');
    expect(closed.stdout).not.toContain('command:');
    cli(['arm', '4'], f); cli(['take'], f);
    const ok = run({});
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('TARGET: production, academy.shivamnamdev.com');
    expect(ok.stdout).toContain('playwright test tests/api');
    expect(ok.stdout).toContain('RUN_TARGET_URL');
    expect(ok.stdout).not.toContain('prod-project');
    expect(run({ RUN_TARGET_URL: 'https://example.com' }).status).toBe(1);
    const perf = spawnSync('node', ['scripts/ci/run-suite.mjs', 'perf', '--dry-run'], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', PROD_COUNTER_FILE: f, RUN_TARGET: 'production', ...prodEnvVars() } as unknown as NodeJS.ProcessEnv });
    expect(perf.status).toBe(1);
  });

  test('[PRODRUN-UNIT-011] the test address is the production address only when run-suite sets it; otherwise the local server', () => {
    const keep = { t: process.env.RUN_TARGET_URL, p: process.env.PORT };
    try {
      delete process.env.RUN_TARGET_URL; process.env.PORT = '3100';
      expect(siteBase()).toBe('http://localhost:3100');
      process.env.RUN_TARGET_URL = 'https://academy.shivamnamdev.com/';
      expect(siteBase()).toBe('https://academy.shivamnamdev.com');
    } finally {
      if (keep.t === undefined) delete process.env.RUN_TARGET_URL; else process.env.RUN_TARGET_URL = keep.t;
      if (keep.p === undefined) delete process.env.PORT; else process.env.PORT = keep.p;
    }
    for (const dir of ['tests/ui', 'tests/api', 'tests/db', 'tests/support']) {
      const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith('.ts') ? [`${d}/${e.name}`] : []);
      for (const f of walk(dir)) if (f !== 'tests/support/site.ts') expect(fs.readFileSync(f, 'utf8'), `${f} opens no hard-coded local address`).not.toMatch(/`http:\/\/localhost:\$\{process\.env\.PORT/);
    }
  });

  test('[PRODRUN-UNIT-012] the nightly lists: a production night swaps api, db, ui, regression and perf for the prod- jobs and keeps watch, unit and files; every name is a known job', () => {
    expect(QA_NIGHT_JOBS).toEqual(['watch', 'unit', 'api', 'db', 'ui', 'regression', 'perf', 'files']);
    expect(PROD_NIGHT_JOBS).toEqual(['watch', 'unit', 'prod-api', 'prod-db', 'prod-ui', 'prod-regression', 'files']);
    expect(PROD_NIGHT_JOBS).not.toContain('perf');
    for (const j of [...QA_NIGHT_JOBS, ...PROD_NIGHT_JOBS]) expect(NIGHTLY_JOBS).toContain(j);
  });

  test('[PRODRUN-UNIT-013] Jenkinsfile.prod runs only through the guarded runner with RUN_TARGET=production, binds the prod- credentials (never a qa- one), takes its own lock and has no timer', () => {
    const f = fs.readFileSync('jenkins/Jenkinsfile.prod', 'utf8');
    const code = f.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
    expect(code).toContain("RUN_TARGET = 'production'");
    expect(code).toContain('node scripts/ci/run-suite.mjs "$SUITE"');
    expect(code).toContain("choices: ['api', 'db', 'ui', 'regression']");
    expect(code).not.toContain('run-suite.mjs perf');
    expect(code).toContain("lock(resource: 'prod-database')");
    expect(code).not.toContain("lock(resource: 'qa-database')");
    const ids = [...code.matchAll(/credentialsId: '([a-z0-9-]+)'/g)].map(m => m[1]);
    expect(ids.length).toBeGreaterThanOrEqual(10);
    for (const id of ids) expect(id.startsWith('prod-'), id).toBe(true);
    expect(code).not.toContain('cron(');
    expect(code).not.toMatch(/\.env/);
    expect(code).not.toContain('PROD_URL');
    expect(code).not.toContain('tests/prod');
    const runbook = fs.readFileSync('docs/architecture/local-jenkins-runbook.md', 'utf8');
    for (const id of ids) expect(runbook, `runbook lists ${id}`).toContain(`\`${id}\``);
    expect(fs.readFileSync('jenkins/Jenkinsfile.nightly', 'utf8')).toContain('node scripts/ci/prod-counter.mjs take');
  });
});
