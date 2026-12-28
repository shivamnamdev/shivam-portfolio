import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { jobRow, rowHealthy, buildNightly, formatNightlyText, formatNightlyHtml, parseJobArg, NIGHTLY_JOBS } from '../../scripts/ci/nightly.mjs';

// Unit level: the nightly report of all Jenkins jobs (SCP-141, docs/architecture/local-jenkins.md section 9). No Jenkins, no browser, no network.
const rep = (specs: Array<[string, 'expected' | 'unexpected' | 'skipped']>) => ({
  stats: { duration: 5000 },
  suites: [{ title: 'a', file: 'ui/a.spec.ts', specs: specs.map(([title, status], i) => ({
    title, line: i + 1, file: 'ui/a.spec.ts',
    tests: [{ status, expectedStatus: status === 'skipped' ? 'skipped' : 'passed', results: [{ status: status === 'unexpected' ? 'failed' : status === 'skipped' ? 'skipped' : 'passed', duration: 100, ...(status === 'unexpected' ? { error: { message: 'boom' } } : {}) }] }],
  })), suites: [] }],
});
const ok = rep([['[A-1] one', 'expected'], ['[A-2] two', 'expected'], ['[A-3] skipped', 'skipped']]);
const bad = rep([['[A-1] one', 'expected'], ['[A-2] two', 'unexpected']]);

test.describe('ci nightly report @unit', () => {
  test('[CI-NIGHT-001] a job row counts passed, failed and skipped from its report', () => {
    const r = jobRow({ name: 'ui', result: 'SUCCESS', durationMs: 60000, url: 'http://j/1/', report: ok });
    expect([r.total, r.passed, r.failed, r.skipped, r.hasResults]).toEqual([3, 2, 0, 1, true]);
    expect(rowHealthy(r)).toBe(true);
  });

  test('[CI-NIGHT-002] a failed test makes the row unhealthy even when Jenkins says SUCCESS; a failed build does too', () => {
    expect(rowHealthy(jobRow({ name: 'ui', result: 'SUCCESS', report: bad }))).toBe(false);
    expect(jobRow({ name: 'ui', result: 'SUCCESS', report: bad }).failures[0]).toContain('[A-2] two');
    expect(rowHealthy(jobRow({ name: 'ui', result: 'FAILURE', report: ok }))).toBe(false);
  });

  test('[CI-NIGHT-003] no report, or a stale one (older than this nightly run), shows the Jenkins result only', () => {
    const none = jobRow({ name: 'db', result: 'SUCCESS' });
    expect(none.hasResults).toBe(false);
    expect(jobRow({ name: 'db', result: 'SUCCESS', report: bad, fresh: false }).failed).toBe(0);
    expect(rowHealthy(none)).toBe(true);
    expect(rowHealthy(jobRow({ name: 'db' }))).toBe(false);   // a job that never ran is not healthy
  });

  test('[CI-NIGHT-004] the verdict, the totals and the unhealthy jobs', () => {
    const rows = [jobRow({ name: 'unit', result: 'SUCCESS', durationMs: 1000, report: ok }), jobRow({ name: 'ui', result: 'SUCCESS', durationMs: 2000, report: bad })];
    const w = buildNightly({ rows, startedAt: '2026-12-13T01:00:00Z' });
    expect(w.verdict).toBe('NEEDS ATTENTION');
    expect(w.unhealthy).toEqual(['ui']);
    expect([w.totals.total, w.totals.passed, w.totals.failed, w.totals.durationMs]).toEqual([5, 3, 1, 3000]);
    expect(buildNightly({ rows: [rows[0]], startedAt: 'x' }).verdict).toBe('ALL PASSED');
  });

  test('[CI-NIGHT-005] the comparison with the previous run lists new and fixed failures', () => {
    const prev = buildNightly({ rows: [jobRow({ name: 'ui', result: 'SUCCESS', report: bad })], startedAt: 'p' });
    const now = buildNightly({ rows: [jobRow({ name: 'ui', result: 'SUCCESS', report: ok }), jobRow({ name: 'api', result: 'SUCCESS', report: ok })], startedAt: 'n', previous: prev });
    const ui = now.changes.find((c: { name: string }) => c.name === 'ui')!;
    expect([ui.failedDelta, ui.newFailures.length, ui.fixed.length]).toEqual([-1, 0, 1]);
    expect(now.changes.find((c: { name: string }) => c.name === 'api')!.hasPrevious).toBe(false);
    expect(buildNightly({ rows: [], startedAt: 'n' }).hasPrevious).toBe(false);
  });

  test('[CI-NIGHT-006] the text and HTML reports name every job, escape test titles and say when there is nothing to compare', () => {
    const rows = [jobRow({ name: 'ui', result: 'FAILURE', url: 'http://j/ui/3/', report: rep([['[A-1] <script>x</script>', 'unexpected']]) })];
    const w = buildNightly({ rows, startedAt: '2026-12-13T01:00:00Z' });
    const text = formatNightlyText(w);
    expect(text).toContain('NIGHTLY REPORT');
    expect(text).toContain('NEEDS ATTENTION');
    expect(text).toContain('no earlier report to compare with');
    const html = formatNightlyHtml(w);
    expect(html).toContain('href="http://j/ui/3/"');
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  test('[CI-NIGHT-007] job arguments: a known job parses (the url may hold a bar), an unknown one is refused', () => {
    expect(parseJobArg('api|SUCCESS|1234|http://j/api/2/')).toEqual({ name: 'api', result: 'SUCCESS', durationMs: 1234, url: 'http://j/api/2/' });
    expect(parseJobArg('perf||x|a|b').url).toBe('a|b');
    // SCP-178: the row the pipeline writes for a job that is missing
    expect(parseJobArg('watch|NOT_RUN|0|')).toEqual({ name: 'watch', result: 'NOT_RUN', durationMs: 0, url: '' });
    expect(() => parseJobArg('rm -rf|SUCCESS|1|u')).toThrow(/unknown job/);
    expect(NIGHTLY_JOBS).toEqual(['watch', 'unit', 'api', 'db', 'ui', 'regression', 'perf', 'files', 'prod-api', 'prod-db', 'prod-ui', 'prod-regression']);   // SCP-180: the prod- jobs of the four production nights
    expect(parseJobArg('prod-api|FAILURE|5|u').name).toBe('prod-api');
  });

  test('[CI-NIGHT-008] the command reads each job workspace, writes the files and compares with the earlier nightly build', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nightly-'));
    const ws = path.join(home, 'workspace', 'shivam-unit', 'test-results');
    fs.mkdirSync(ws, { recursive: true });
    fs.writeFileSync(path.join(ws, 'results.json'), JSON.stringify(bad));
    const prevDir = path.join(home, 'jobs', 'shivam-nightly', 'builds', '1', 'archive', 'nightly-report');
    fs.mkdirSync(prevDir, { recursive: true });
    fs.writeFileSync(path.join(prevDir, 'nightly-report.json'), JSON.stringify(buildNightly({ rows: [jobRow({ name: 'unit', result: 'SUCCESS', report: ok })], startedAt: 'old' })));
    const out = path.join(home, 'out');
    const r = spawnSync('node', ['scripts/ci/nightly-report.mjs', '--jenkins-home', home, '--out', out, '--started', '2020-01-01T00:00:00Z', '--build', '2',
      '--job', 'unit|SUCCESS|1000|http://j/unit/9/', '--job', 'api|FAILURE|2000|http://j/api/9/'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('NEEDS ATTENTION');
    expect(r.stdout).toContain('unit: failed +1, new failures: 1');
    const json = JSON.parse(fs.readFileSync(path.join(out, 'nightly-report.json'), 'utf8'));
    expect(json.rows.map((x: { name: string }) => x.name)).toEqual(['unit', 'api']);
    expect(fs.existsSync(path.join(out, 'index.html'))).toBe(true);
    fs.rmSync(home, { recursive: true, force: true });
  });
});
