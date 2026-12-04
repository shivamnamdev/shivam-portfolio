import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { classify, areaOf, firstErrorLine, summarize, formatSummary, formatDuration } from '../../scripts/ci/summary.mjs';

// Unit level: the run summary printed at the end of each Jenkins job (SCP-135, docs/architecture/local-jenkins.md). No browser, no network.
const res = (status: string, duration = 1000, message?: string) => ({ status, duration, ...(message ? { error: { message } } : {}) });
const t = (status: string, expectedStatus: string, results: unknown[]) => ({ status, expectedStatus, projectName: 'chromium', results });
const spec = (title: string, line: number, test: unknown) => ({ title, line, file: '', tests: [test] });
const fileSuite = (file: string, specs: Array<ReturnType<typeof spec>>, nested: unknown[] = []) =>
  ({ title: file, file, specs: specs.map((s) => ({ ...s, file })), suites: nested });

const REPORT = {
  stats: { duration: 3_725_000 },
  suites: [
    fileSuite('ui/admin/a.spec.ts', [
      spec('[ADM-001] passes', 10, t('expected', 'passed', [res('passed', 2000)])),
      spec('[ADM-002] fails', 20, t('unexpected', 'passed', [res('failed', 30000, '\u001b[31mError: expect(received).toBe(expected)\u001b[39m\n\nExpected: 1')])),
    ], [
      { title: 'describe block', specs: [{ ...spec('[ADM-003] nested and skipped', 30, t('skipped', 'skipped', [res('skipped', 0)])), file: 'ui/admin/a.spec.ts' }], suites: [] },
    ]),
    fileSuite('ui/public/b.spec.ts', [
      spec('[PUB-006] known gap', 5, t('expected', 'failed', [res('failed', 4000, 'Error: not found')])),
      spec('[PUB-007] flaky', 6, t('flaky', 'passed', [res('failed', 5000, 'Error: x'), res('passed', 1000)])),
      spec('[PUB-008] never started', 7, t('skipped', 'passed', [])),
    ]),
    fileSuite('api/c.spec.ts', [spec('[API-001] slowest', 1, t('expected', 'passed', [res('passed', 90000)]))]),
  ],
};

test.describe('ci run summary @unit', () => {
  test('[CI-UNIT-017] each Playwright outcome lands in the right bucket', () => {
    expect(classify(t('expected', 'passed', [res('passed')]))).toBe('passed');
    expect(classify(t('expected', 'failed', [res('failed')]))).toBe('expectedFailures');
    expect(classify(t('unexpected', 'passed', [res('failed')]))).toBe('failed');
    expect(classify(t('unexpected', 'failed', [res('passed')]))).toBe('failed');   // a test.fail() test that passed is a failure
    expect(classify(t('flaky', 'passed', [res('failed'), res('passed')]))).toBe('flaky');
    expect(classify(t('skipped', 'skipped', [res('skipped', 0)]))).toBe('skipped');
    expect(classify(t('skipped', 'passed', []))).toBe('notRun');
    expect(classify(t('weird', 'passed', []))).toBe('notRun');
  });

  test('[CI-UNIT-018] areas are spec folders and errors are one clean line', () => {
    expect(areaOf('ui/admin/a.spec.ts')).toBe('ui/admin');
    expect(areaOf('api/c.spec.ts')).toBe('api');
    expect(areaOf('top.spec.ts')).toBe('top.spec.ts');
    expect(areaOf(undefined)).toBe('(unknown)');
    expect(firstErrorLine(t('unexpected', 'passed', [res('failed', 1, '\u001b[31m\n  Error: boom  \nmore')]))).toBe('Error: boom');
    expect(firstErrorLine(t('unexpected', 'passed', [res('failed', 1, 'x'.repeat(300))])).length).toBe(160);
    expect(firstErrorLine(t('unexpected', 'failed', [res('passed')]))).toBe('expected to fail, but passed');
    expect(firstErrorLine(t('unexpected', 'passed', []))).toBe('');
  });

  test('[CI-UNIT-019] summarize counts totals, areas, failures and the slowest tests, nested describes included', () => {
    const s = summarize(REPORT, { slowest: 2 });
    expect(s.totals).toEqual({ passed: 2, failed: 1, flaky: 1, skipped: 1, expectedFailures: 1, notRun: 1, durationMs: 3_725_000 });
    expect(s.areas).toEqual([
      { area: 'api', passed: 1, failed: 0, flaky: 0, skipped: 0 },
      { area: 'ui/admin', passed: 1, failed: 1, flaky: 0, skipped: 1 },
      { area: 'ui/public', passed: 1, failed: 0, flaky: 1, skipped: 1 },
    ]);
    expect(s.failures).toEqual([
      { title: '[ADM-002] fails', location: 'ui/admin/a.spec.ts:20', error: 'Error: expect(received).toBe(expected)' },
      { title: '[PUB-007] flaky', location: 'ui/public/b.spec.ts:6', error: 'flaky: passed on a retry' },
    ]);
    expect(s.slowest.map((x) => x.title)).toEqual(['[API-001] slowest', '[ADM-002] fails']);
    expect(summarize({}).totals).toEqual({ passed: 0, failed: 0, flaky: 0, skipped: 0, expectedFailures: 0, notRun: 0, durationMs: 0 });
  });

  test('[CI-UNIT-020] the printed summary shows the verdict, the tables and each failure', () => {
    expect(formatDuration(0)).toBe('0ms');
    expect(formatDuration(251)).toBe('251ms');
    expect(formatDuration(5_400)).toBe('5s');
    expect(formatDuration(125_000)).toBe('2m 5s');
    expect(formatDuration(3_725_000)).toBe('1h 2m');
    const text = formatSummary(summarize(REPORT), { suite: 'ui' });
    expect(text).toContain('RUN SUMMARY (ui): FAILED');
    expect(text).toMatch(/\|\s+7 \|\s+2 \|\s+1 \|\s+1 \|\s+1 \|\s+1 \|\s+1 \| 1h 2m\s+\|/);
    expect(text).toContain('| ui/admin  |');
    expect(text).toContain('Failed and flaky (2):');
    expect(text).toContain('ui/admin/a.spec.ts:20');
    expect(text).toContain('Slowest tests:');
    const green = formatSummary(summarize({ stats: { duration: 1000 }, suites: [REPORT.suites[2]] }));
    expect(green).toContain('RUN SUMMARY: PASSED');
    expect(green).toContain('Failed and flaky: none');
  });

  test('[CI-UNIT-021] run-summary.mjs prints the table from a file and never fails the build', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-summary-'));
    const file = path.join(dir, 'results.json');
    fs.writeFileSync(file, JSON.stringify(REPORT));
    const ok = spawnSync('node', ['scripts/ci/run-summary.mjs', file, '--suite', 'regression'], { encoding: 'utf8' });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('RUN SUMMARY (regression): FAILED');
    const flagFirst = spawnSync('node', ['scripts/ci/run-summary.mjs', '--suite', 'api', file], { encoding: 'utf8' });
    expect(flagFirst.stdout).toContain('RUN SUMMARY (api): FAILED');
    const missing = spawnSync('node', ['scripts/ci/run-summary.mjs', path.join(dir, 'nope.json')], { encoding: 'utf8' });
    expect(missing.status).toBe(0);
    expect(missing.stdout).toContain('no readable results');
    fs.writeFileSync(file, '{ not json');
    expect(spawnSync('node', ['scripts/ci/run-summary.mjs', file], { encoding: 'utf8' }).status).toBe(0);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
