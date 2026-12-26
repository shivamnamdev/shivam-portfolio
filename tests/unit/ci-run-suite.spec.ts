import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { SUITES, SUITE_NAMES, FIXED_ENV, buildInvocation, checkQaGuard, keepAwake } from '../../scripts/ci/suites.mjs';

// Unit level: what each Jenkins pipeline runs and the QA-only guard (docs/architecture/local-jenkins.md). No browser, no network.
const QA = 'https://qa-project.supabase.co';
const env = (o: Record<string, string> = {}) => ({ EXPECTED_QA_SUPABASE_URL: QA, NEXT_PUBLIC_SUPABASE_URL: QA, ...o });
const run = (args: string[], e: Record<string, string> = {}) =>
  spawnSync('node', ['scripts/ci/run-suite.mjs', ...args], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...e } as unknown as NodeJS.ProcessEnv });

test.describe('ci run-suite @unit', () => {
  test('[CI-UNIT-001] the six pipelines (seven suites, perf has a production-build one) exist and each maps to its own test folder, never to tests/prod', () => {
    expect(SUITE_NAMES).toEqual(['unit', 'api', 'db', 'ui', 'files', 'regression', 'perf', 'watch', 'perf-prod']);
    for (const name of SUITE_NAMES) expect(buildInvocation(name).args.join(' ')).not.toContain('tests/prod');
    expect(buildInvocation('api').args).toContain('tests/api');
    expect(buildInvocation('db').args).toContain('tests/db');
    expect(buildInvocation('ui').args).toContain('tests/ui');
    expect(buildInvocation('perf').args).toContain('tests/perf/perf-budgets.spec.ts');
    expect(buildInvocation('perf-prod').args).toContain('tests/perf/perf-production.spec.ts');
  });

  test('[CI-UNIT-002] every command is Chromium, one worker, no retries, port 3100 and the QA fixtures flags; regression is the @regression tag over unit, api, db and ui', () => {
    for (const name of SUITE_NAMES) {
      const inv = buildInvocation(name);
      expect(inv.command).toBe('npx');
      expect(inv.args.slice(0, 2)).toEqual(['playwright', 'test']);
      expect(inv.args).toEqual(expect.arrayContaining(['--project=chromium', '--workers=1', '--retries=0']));
      const extra: Record<string, Record<string, string>> = { 'perf-prod': { PORT: '3101', PERF_PRODUCTION: '1', PERF_SCALE: '0.4', PW_NO_WEBSERVER: '1' }, unit: { PW_NO_WEBSERVER: '1' } };
      expect(inv.env).toEqual({ ...FIXED_ENV, ...(extra[name] ?? {}) });
    }
    expect(FIXED_ENV.PORT).toBe('3100');
    const reg = buildInvocation('regression').args;
    expect(reg).toEqual(expect.arrayContaining(['tests/unit', 'tests/api', 'tests/db', 'tests/ui', '--grep', '@regression']));
  });

  test('[CI-UNIT-003] an unknown suite is refused with the list of known names', () => {
    expect(() => buildInvocation('prod')).toThrow(/unknown suite "prod".*unit, api, db, ui, files, regression, perf, watch, perf-prod/);
    expect(checkQaGuard('prod', env()).ok).toBe(false);
  });

  test('[CI-UNIT-004] the QA guard passes when the database is the named QA project (case and trailing slash ignored)', () => {
    expect(checkQaGuard('api', env()).ok).toBe(true);
    expect(checkQaGuard('api', env({ NEXT_PUBLIC_SUPABASE_URL: `${QA.toUpperCase()}/` })).ok).toBe(true);
  });

  test('[CI-UNIT-005] the QA guard refuses a different project, a missing URL, a missing expected URL and PROD_URL, without printing any URL', () => {
    const other = checkQaGuard('db', env({ NEXT_PUBLIC_SUPABASE_URL: 'https://production.supabase.co' }));
    expect(other.ok).toBe(false);
    expect(other.reason).not.toContain('production.supabase.co');
    expect(other.reason).not.toContain('qa-project');
    expect(checkQaGuard('ui', { NEXT_PUBLIC_SUPABASE_URL: QA }).ok).toBe(false);
    expect(checkQaGuard('ui', { EXPECTED_QA_SUPABASE_URL: QA }).ok).toBe(false);
    expect(checkQaGuard('ui', env({ PROD_URL: 'https://www.example.com' })).ok).toBe(false);
    expect(checkQaGuard('unit', env({ PROD_URL: 'https://www.example.com' })).ok).toBe(false);
  });

  test('[CI-UNIT-006] the unit suite needs no database, so it runs without the QA variables', () => {
    expect(SUITES.unit.usesDatabase).toBe(false);
    expect(checkQaGuard('unit', {}).ok).toBe(true);
    expect(buildInvocation('perf-prod').env.PW_NO_WEBSERVER).toBe('1');
    for (const name of SUITE_NAMES.filter((n) => n !== 'unit' && n !== 'watch' && n !== 'perf-prod')) expect(checkQaGuard(name, {}).ok).toBe(false);
  });

  test('[CI-UNIT-007] the runner: --dry-run prints the command and exits 0, a wrong database exits 1 and runs nothing, bad usage exits 2', () => {
    const ok = run(['api', '--dry-run'], env());
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('suite: api');
    expect(ok.stdout).toContain('playwright test tests/api');
    expect(ok.stdout).not.toContain(QA);
    const refused = run(['api', '--dry-run'], env({ NEXT_PUBLIC_SUPABASE_URL: 'https://production.supabase.co' }));
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain('Refused');
    expect(refused.stdout).not.toContain('command:');
    expect(run([], {}).status).toBe(2);
    expect(run(['nonsense'], {}).status).toBe(2);
  });

  test('[CI-UNIT-008] the unit and perf-prod suites start no dev server (the config honours PW_NO_WEBSERVER; perf-prod uses the server the Jenkinsfile starts on 3101), the other suites keep it', () => {
    expect(buildInvocation('unit').env.PW_NO_WEBSERVER).toBe('1');
    expect(buildInvocation('perf-prod').env.PW_NO_WEBSERVER).toBe('1');
    for (const name of SUITE_NAMES.filter((n) => n !== 'unit' && n !== 'perf-prod')) expect(buildInvocation(name).env.PW_NO_WEBSERVER).toBeUndefined();
    const cfg = fs.readFileSync('playwright.config.ts', 'utf8');
    expect(cfg).toMatch(/webServer: \(PROD_URL \|\| process\.env\.PW_NO_WEBSERVER === '1'\) \? undefined/);
  });

  test('[CI-UNIT-016] on macOS the run is wrapped in caffeinate -dims so a sleeping display cannot suspend the browser network (SCP-130); other systems run the command unchanged', () => {
    const base = buildInvocation('ui');
    const mac = keepAwake(base, 'darwin');
    expect(mac.command).toBe('caffeinate');
    expect(mac.args.slice(0, 2)).toEqual(['-dims', 'npx']);
    expect(mac.args.slice(2)).toEqual(base.args);
    expect(mac.env).toEqual(base.env);
    expect(keepAwake(base, 'linux')).toEqual(base);
    expect(keepAwake(base, 'win32')).toEqual(base);
    expect(run(['ui', '--dry-run'], env()).stdout).toContain(process.platform === 'darwin' ? 'command: caffeinate -dims npx playwright test' : 'command: npx playwright test');
  });
});
