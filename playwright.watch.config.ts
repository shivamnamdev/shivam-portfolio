import { defineConfig } from '@playwright/test';

// The nightly watch of the live addresses (docs/architecture/prod-watch.md): request-only specs in tests/watch, no browser, no web server, no database, no global setup.
// Run it with `node scripts/ci/run-suite.mjs watch`; WATCH_PHASE=dual|moved (default dual) picks the checks. The main config never runs tests/watch.
export default defineConfig({
  testDir: './tests/watch',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['allure-playwright', { resultsDir: 'allure-results', detail: true, suiteTitle: false }],
    ...(process.env.JENKINS_URL ? [['junit', { outputFile: 'test-results/junit.xml' }] as ['junit', { outputFile: string }]] : []),
    ...(process.env.JENKINS_URL ? [['json', { outputFile: 'test-results/results.json' }] as ['json', { outputFile: string }]] : []),
  ],
  projects: [{ name: 'chromium' }],   // the name only matches the other suites' --project flag; no browser is started
});
