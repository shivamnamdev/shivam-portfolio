import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { SUITE_NAMES } from '../../scripts/ci/suites.mjs';

// Unit level: the Jenkinsfiles, the plugin list and the runbook agree with the runner (docs/architecture/local-jenkins.md). No Jenkins needed.
const JOBS = ['unit', 'api', 'db', 'ui', 'regression', 'perf', 'files'];
const read = (p: string) => fs.readFileSync(p, 'utf8');
const runbook = read('docs/architecture/local-jenkins-runbook.md');

test.describe('ci jenkinsfiles @unit', () => {
  test('[CI-UNIT-010] every pipeline has a Jenkinsfile that runs its own suite through the guarded runner', () => {
    for (const job of JOBS) {
      const f = read(`jenkins/Jenkinsfile.${job}`);
      expect(SUITE_NAMES).toContain(job);
      expect(f).toContain(`node scripts/ci/run-suite.mjs ${job}`);
      expect(f).toContain('disableConcurrentBuilds()');
      expect(f).toContain("junit allowEmptyResults: true, testResults: 'test-results/junit.xml'");
    }
    expect(read('jenkins/Jenkinsfile.perf')).toContain('node scripts/ci/run-suite.mjs perf-prod');
    expect(read('jenkins/Jenkinsfile.perf')).toContain('node scripts/ci/run-suite.mjs perf-prod --dry-run');   // the guard before the long build
  });

  test('[CI-UNIT-011] database pipelines take the shared QA lock and the credentials; the unit pipeline needs neither', () => {
    for (const job of JOBS.filter(j => j !== 'unit')) {
      const f = read(`jenkins/Jenkinsfile.${job}`);
      expect(f).toContain("lock(resource: 'qa-database')");
      expect(f).toContain('withCredentials');
      expect(f).toContain("credentialsId: 'qa-expected-supabase-url'");
    }
    const unit = read('jenkins/Jenkinsfile.unit');
    expect(unit).not.toContain('lock(');
    expect(unit).not.toContain('withCredentials');
  });

  test('[CI-UNIT-012] no Jenkinsfile reads an .env file, runs the production specs or sets PROD_URL', () => {
    for (const job of JOBS) {
      const f = read(`jenkins/Jenkinsfile.${job}`).split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
      expect(f).not.toMatch(/\.env/);
      expect(f).not.toContain('tests/prod');
      expect(f).not.toContain('PROD_URL');
    }
  });

  test('[CI-UNIT-013] only the nightly chain has a timer: every night, after midnight; no single job has its own (SCP-143)', () => {
    for (const job of JOBS) expect(read(`jenkins/Jenkinsfile.${job}`)).not.toContain('cron(');
    expect(read('jenkins/Jenkinsfile.nightly')).toContain("cron('H(30-59) 0 * * *')");
    expect(fs.existsSync('jenkins/Jenkinsfile.weekly')).toBe(false);
  });

  test('[CI-UNIT-030] the nightly chain runs the jobs in database mode and the files-only cases in files mode, carries on after a failure, keeps the Mac awake, binds no credential and publishes the report (SCP-141, SCP-143)', () => {
    const f = read('jenkins/Jenkinsfile.nightly');
    expect(f).toContain("def names = prodNight ? ['watch', 'unit', 'prod-api', 'prod-db', 'prod-ui', 'prod-regression', 'files'] : ['watch', 'unit', 'api', 'db', 'ui', 'regression', 'perf', 'files']");   // SCP-180
    expect(f).toContain('for (def name in names) {');
    expect(f).toContain("parameters: (name == 'watch' || name.startsWith('prod-')) ? [] : [string(name: 'PORTAL_MODE', value: mode)]");
    expect(f).toContain('wait: true, propagate: false');
    expect(f).toContain("def mode = name == 'files' ? 'files' : 'database'");
    expect(f).toContain("name: 'PORTAL_MODE', value: mode");
    // SCP-178: a missing or unstartable job becomes a NOT_RUN row, the chain carries on
    expect(f).toContain('try {');
    expect(f).toContain('} catch (err) {');
    expect(f).toContain('|NOT_RUN|0|');
    expect(f.indexOf('try {')).toBeLessThan(f.indexOf('build(job:'));
    expect(f.indexOf('build(job:')).toBeLessThan(f.indexOf('} catch (err) {'));
    expect(f).toContain('caffeinate -dims -t 18000');
    expect(f).not.toContain('credentialsId');
    expect(f).not.toContain('PROD_URL');
    expect(f).toContain('node scripts/ci/nightly-report.mjs');
    expect(f).toContain("reportName: 'Nightly Report', reportDir: 'nightly-report'");
    expect(f).toContain("archiveArtifacts artifacts: 'nightly-report/**'");
    expect(runbook).toContain('shivam-nightly');
  });

  test('[CI-UNIT-014] every credential id a Jenkinsfile binds is listed in the runbook, and the plugin list has what the Jenkinsfiles use', () => {
    const ids = new Set<string>();
    for (const job of JOBS) for (const m of read(`jenkins/Jenkinsfile.${job}`).matchAll(/credentialsId: '([a-z0-9-]+)'/g)) ids.add(m[1]);
    expect(ids.size).toBeGreaterThanOrEqual(10);
    for (const id of ids) expect(runbook, `runbook lists ${id}`).toContain(`\`${id}\``);
    const plugins = read('jenkins/plugins.txt').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.trim());
    for (const need of ['workflow-aggregator', 'git', 'credentials-binding', 'junit', 'lockable-resources', 'timestamper', 'ansicolor']) expect(plugins).toContain(need);
  });

  test('[CI-UNIT-022] every pipeline cleans the Allure results, publishes the Allure and Playwright reports and prints the run summary (SCP-135)', () => {
    for (const job of JOBS) {
      const f = read(`jenkins/Jenkinsfile.${job}`);
      expect(f).toContain("npm ci && rm -rf allure-results allure-report");
      expect(f).toContain('npx allure generate allure-results -o allure-report --clean');
      expect(f).toContain("reportName: 'Allure Report', reportDir: 'allure-report'");
      expect(f).toContain("reportName: 'Playwright Report', reportDir: 'playwright-report'");
      expect(f).toContain(`node scripts/ci/run-summary.mjs --suite ${job === 'perf' ? 'perf-prod' : job} || true`);
      const post = f.slice(f.indexOf('post {'));
      expect(post.indexOf('run-summary.mjs')).toBeGreaterThan(post.indexOf('publishHTML'));   // the table is the last thing in the console
    }
    expect(read('jenkins/Jenkinsfile.perf')).toContain('node scripts/ci/run-summary.mjs --suite perf || true');   // perf-prod empties test-results
    expect(read('jenkins/plugins.txt')).toMatch(/^htmlpublisher$/m);
    const csp = read('jenkins/init.groovy.d/report-csp.groovy');
    expect(csp).toContain('hudson.model.DirectoryBrowserSupport.CSP');
    expect(csp).toContain("object-src 'none'");
    expect(runbook).toContain('init.groovy.d/report-csp.groovy');
  });

  test('[CI-UNIT-015] pipelines that start the app give it the QA free-coupon users (api, ui, regression) and a mock OpenAI key (also perf); no real value is committed', () => {
    for (const job of ['api', 'ui', 'regression', 'files']) {
      const f = read(`jenkins/Jenkinsfile.${job}`);
      expect(f).toContain("credentialsId: 'qa-free-coupon-users', variable: 'NEXT_PUBLIC_QA_FREE_COUPON_USERS'");
      expect(f).toContain("OPENAI_API_KEY = 'qa-mock-not-a-real-key'");
    }
    // SCP-129: the curriculum editor reads YouTube details only with a non-empty public key (ADMUI-CUR-012); the specs mock the call
    for (const job of ['ui', 'regression']) expect(read(`jenkins/Jenkinsfile.${job}`)).toContain("NEXT_PUBLIC_YOUTUBE_API_KEY = 'qa-mock-not-a-real-key'");
    expect(read('jenkins/Jenkinsfile.perf')).toContain("OPENAI_API_KEY = 'qa-mock-not-a-real-key'");
    for (const job of JOBS) expect(read(`jenkins/Jenkinsfile.${job}`)).not.toMatch(/user_[A-Za-z0-9]{20,}/);
  });

  // SCP-148: the nightly runs in database mode, so every case that is skipped or expected to fail there must also run in the files job.
  test('[CI-UNIT-031] a spec that skips or expects failure in database mode tags its cases @files-mode, and the files job never sets the flags', () => {
    const specs: string[] = [];
    const walk = (dir: string) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) walk(p); else if (p.endsWith('.spec.ts')) specs.push(p); } };
    walk('tests/api'); walk('tests/ui');
    const filesOnly = /test\.(skip|fail)\(process\.env\.PORTAL_[A-Z]+ === 'database'/;
    // a spec that is itself gated on database mode (portal-catalog, CAT-UI-004 needs a mix no job sets) never ran in files mode
    const needing = specs.filter(p => filesOnly.test(read(p)) && !/test\.skip\(process\.env\.PORTAL_[A-Z]+ !== 'database'/.test(read(p)));
    expect(needing.length).toBeGreaterThanOrEqual(1);   // was 3 until SCP-137 removed the two coupon expected failures
    for (const p of needing) expect(read(p), `${p} tags @files-mode`).toContain("tag: '@files-mode'");
    expect(read('jenkins/Jenkinsfile.files')).not.toContain('PORTAL_CATALOG=database');
  });
});
