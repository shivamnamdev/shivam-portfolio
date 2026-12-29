import { defineConfig, devices } from '@playwright/test';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// import path from 'path';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

// Load .env.local for local runs (tests read ADMIN_API_KEY); in CI the values come from GitHub Secrets.
try { process.loadEnvFile('.env.local'); } catch { /* file not present, e.g. in CI */ }

// PORT lets a flagged run (e.g. NEXT_PUBLIC_QA_FIXTURES=1) use its own server instead of reusing one on 3000.
const PORT = process.env.PORT ?? '3000';

// SCP-119: PROD_URL (for example https://www.shivamnamdev.com, the address the site redirects to) switches the run to the read-only phone checks in tests/prod against the live site:
// no local server, no seeding, a saved sign-in session (npm run prod:session) and two phone profiles on the Chromium engine.
const PROD_URL = process.env.PROD_URL?.replace(/\/$/, '');
const PROD_SESSION = '.tmp/prod-session.json';

// SCP-180: RUN_TARGET_URL (set only by scripts/ci/run-suite.mjs for the four production nights, never by hand) points the normal suites at the live address:
// no local server; seeding, tests and reports are unchanged.
const TARGET_URL = process.env.RUN_TARGET_URL?.replace(/\/$/, '');

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: PROD_URL ? './tests/prod' : './tests',
  testIgnore: PROD_URL ? [] : ['**/tests/prod/**', '**/tests/watch/**'],   // tests/watch hits the live site: it has its own config
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  /* html for local browsing; allure-results feeds `npm run report:allure` (failure report, see tests/README.md). */
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['allure-playwright', { resultsDir: 'allure-results', detail: true, suiteTitle: false }],
    /* JUnit XML for the Jenkins test-result trend (docs/architecture/local-jenkins.md); only when Jenkins runs the suite. */
    ...(process.env.JENKINS_URL ? [['junit', { outputFile: 'test-results/junit.xml' }] as ['junit', { outputFile: string }]] : []),
    /* JSON report for the run summary table printed by scripts/ci/run-summary.mjs at the end of each Jenkins job (SCP-135). */
    ...(process.env.JENKINS_URL ? [['json', { outputFile: 'test-results/results.json' }] as ['json', { outputFile: string }]] : []),
  ],
  /* Seeds the canonical persona enrolments once per run (only when E2E_SEED_PERSONAS=1) and restores them after. */
  globalSetup: PROD_URL ? undefined : './tests/support/global-setup.ts',
  globalTeardown: PROD_URL ? undefined : './tests/support/global-teardown.ts',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  // use: {
  //   /* Base URL to use in actions like `await page.goto('')`. */
  //   // baseURL: 'http://localhost:3000',

  //   /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
  //   trace: 'on-first-retry',
  // },

  /* Configure projects for major browsers */
  projects: PROD_URL ? [
    { name: 'phone-ios-size', use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium', storageState: PROD_SESSION } },
    { name: 'phone-android', use: { ...devices['Pixel 7'], storageState: PROD_SESSION } },
  ] : [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Run your local dev server before starting the tests */
  /* PW_NO_WEBSERVER=1 (set by the Jenkins unit suite): pure unit specs need no dev server, and one cannot start without the Clerk keys. */
  webServer: (PROD_URL || process.env.PW_NO_WEBSERVER === '1') ? undefined : {
    command: `npm run dev -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: { NEXT_DIST_DIR: PORT === '3000' ? '.next' : '.next-e2e' },
    timeout: 120 * 1000,
  },
  use: {
    baseURL: PROD_URL ?? TARGET_URL ?? `http://localhost:${PORT}`, // 🚨 Sets the base URL for all tests
    trace: 'on-first-retry',
  },
});
