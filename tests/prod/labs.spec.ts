import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

// SCP-142 · read-only Open Labs checks against the live site, on the two phone profiles of tests/prod. Run: PROD_URL=https://www.shivamnamdev.com npx playwright test tests/prod/labs.spec.ts
// Nothing is written: no Submit is pressed, no guest answer is claimed, no hint or solution is opened, nothing in the admin portal is changed.
// The Python Run happens in the browser only, and the Git terminal is the in-browser simulator; every test fails if any POST reaches /api/labs.
// The guest checks use an empty browser (no session); the rest use the saved owner session (npm run prod:session), which must be an admin for PRD-LAB-009.
// The checks follow the live catalog: a check that needs something the site does not have yet (a Python challenge, a Git track) is skipped and says why.
// Every published lab is open to everyone; solutions open after the learner's own submission, 2 free per track, then for points
// (docs/architecture/labs-open-and-solution-points.md). No solution is ever unlocked here: that would spend the owner's free ones or points.
const SESSION = '.tmp/prod-session.json';
type Challenge = { slug: string; title: string };
type Track = { slug: string; title: string; kind: string; courseSlug?: string; challenges: Challenge[] };
const LEARNER_KEYS = ['constraintsMd', 'difficulty', 'hasSolution', 'hintCount', 'history', 'kind', 'points', 'samples', 'slug', 'solutionAccess', 'starter', 'statementMd', 'tags', 'tests', 'title', 'trackSlug'];
const ACCESS_STATES = ['signed-out', 'submit-first', 'unavailable', 'unlocked', 'free', 'buy', 'short'];
const re = (t: string) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

async function catalog(page: Page): Promise<Track[]> {
  const res = await page.request.get('/api/labs/tracks');
  expect(res.status(), 'GET /api/labs/tracks').toBe(200);
  return (await res.json()).data;
}
/** Runs fn over items, `size` at a time: the catalog holds hundreds of challenges and one request after another outlasts the test time limit. */
async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}
async function noSidewaysScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'the page must not scroll sideways').toBeLessThanOrEqual(1);
}
/** Records every write to the labs API; the test ends by checking there was none. */
function watchWrites(page: Page) {
  const writes: string[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET' && new URL(r.url()).pathname.startsWith('/api/labs')) writes.push(`${r.method()} ${r.url()}`); });
  return writes;
}
/** Clerk's session token lives about a minute: load a page and let Clerk refresh it before calling the API with the saved session. */
async function freshSession(page: Page) {
  await page.goto('/labs');
  await page.waitForFunction(() => (window as any).Clerk?.loaded, undefined, { timeout: 30_000 });
  const signedIn = await page.evaluate(async () => { const c = (window as any).Clerk; if (!c.session) return false; await c.session.getToken({ skipCache: true }); return true; });
  expect(signedIn, 'the saved session is signed out: run npm run prod:session again').toBe(true);
}
async function adminList(page: Page, path: string) {
  const items: any[] = [];
  let cursor: string | null = null;
  do {
    const res = await page.request.get(`/api/admin/v1${path}?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    expect(res.status(), `GET /api/admin/v1${path} (is the saved session an admin?)`).toBe(200);
    const data = (await res.json()).data;
    items.push(...data.items);
    cursor = data.nextCursor;
  } while (cursor);
  return items;
}

test.beforeAll(() => { if (!fs.existsSync(SESSION)) throw new Error('No saved session: run PROD_URL=... npm run prod:session first'); });

test.describe('PROD Open Labs, signed out (SCP-142)', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test.setTimeout(180_000);

  test('[PRD-LAB-001] /labs lists every live track; every question is a link a guest can open, with no lock and no "Free to try"', async ({ page }) => {
    const writes = watchWrites(page);
    const tracks = await catalog(page);
    await page.goto('/labs');
    await expect(page.getByRole('heading', { name: 'Labs', level: 1 })).toBeVisible();
    if (tracks.length === 0) { await expect(page.getByText('No labs are published yet.')).toBeVisible(); return; }
    const TAB: Record<string, string> = { python: 'Python', git: 'Git', linux: 'Linux' };   // the /labs technology tabs (labs-catalog-tabs.md)
    for (const t of tracks) {
      const tab = page.getByRole('tablist', { name: 'Technologies' }).getByRole('tab', { name: new RegExp(`^${TAB[t.kind]}`) });
      if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.tap();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      const box = page.locator(`section#${t.slug}`);
      await expect(box.getByRole('heading', { name: t.title })).toBeVisible({ timeout: 30_000 });
      // the day tables start collapsed (labs-level-tables.md section 7): open every group so each row can be seen
      const closed = box.locator('button[aria-expanded="false"]');
      for (let n = await closed.count(); n > 0; n = await closed.count()) await closed.first().tap();   // each tap removes one from the match
      for (const c of t.challenges) {
        // by address, not by title: two labs can share a title
        const row = box.locator(`a[href="/labs/${t.slug}/${c.slug}"]`);
        await expect(row, `${t.slug}/${c.slug}`).toBeVisible();
        await expect(row).toContainText(re(c.title));
      }
      await expect(box.locator('button:not([aria-expanded])'), `${t.slug}: no row is a locked button (the day headers are buttons that expand)`).toHaveCount(0);
    }
    await noSidewaysScroll(page);
    await page.screenshot({ path: 'test-results/prod-labs-list-guest.png', fullPage: true });

    await expect(page.getByText('Free to try')).toHaveCount(0);
    await expect(page.getByLabel('Sign in to open')).toHaveCount(0);
    expect(writes).toEqual([]);
  });

  test('[PRD-LAB-002] the labs API opens every question to a guest but never sends hidden tests, hint text or the solution', async ({ page }) => {
    test.setTimeout(300_000);
    const tracks = await catalog(page);
    test.skip(tracks.length === 0, 'no labs are published on this site yet');
    await inBatches(tracks.flatMap((t) => t.challenges), 10, async (c) => {
      const res = await page.request.get(`/api/labs/challenges/${c.slug}`);
      const body = await res.json();
      expect(res.status(), `${c.slug} is open to a guest`).toBe(200);
      const d = body.data;
      expect(d.solutionAccess, `${c.slug}: a guest is asked to sign in for the solution`).toEqual({ state: 'signed-out' });
      const text = JSON.stringify(d);
      expect(text, `${c.slug}: no solution in the challenge`).not.toContain('explanationMd');
      for (const k of Object.keys(d)) expect(LEARNER_KEYS, `${c.slug}: unexpected field "${k}" sent to a guest`).toContain(k);
      expect(d.history).toEqual([]);
      expect(d.samples.every((s: any) => s.visibility === 'sample'), `${c.slug}: only sample checks travel in full`).toBe(true);
      for (const h of d.tests.filter((x: any) => x.visibility === 'hidden')) expect(Object.keys(h).sort(), `${c.slug}: a hidden test is a name only`).toEqual(['id', 'name', 'visibility']);
      const sol = await page.request.get(`/api/labs/solution/${c.slug}`);
      expect(sol.status(), `${c.slug}: the solution stays closed for a guest`).toBe(401);
    });
  });

  test('[PRD-LAB-003] an unknown or unpublished challenge address says so, and the API answers not found', async ({ page }) => {
    const res = await page.request.get('/api/labs/challenges/prd-lab-no-such-challenge');
    expect(res.status()).toBe(404);
    await page.goto('/labs/prd-lab-track/prd-lab-no-such-challenge');
    await expect(page.getByText('This challenge does not exist or is not published.')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.monaco-editor')).toHaveCount(0);
  });

  test('[PRD-LAB-004] the last question of a track opened by its address shows the question, and its Solution tab asks a guest to sign in', async ({ page }) => {
    const t = (await catalog(page)).find((x) => x.challenges.length > 0);
    test.skip(!t, 'no labs are published on this site yet');
    const c = t!.challenges[t!.challenges.length - 1];
    await page.goto(`/labs/${t!.slug}/${c.slug}`);
    await expect(page.getByRole('heading', { name: c.title, level: 1 })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Sign in to open this question.')).toHaveCount(0);
    await page.getByRole('tablist', { name: 'Question panel' }).getByRole('tab', { name: 'Solution' }).tap();
    const gate = page.getByTestId('solution-gate');
    await expect(gate).toHaveAttribute('data-state', 'signed-out');
    await gate.getByRole('button', { name: 'Sign in' }).tap();
    await expect(page.getByRole('dialog', { name: 'Sign in to save your progress' })).toBeVisible();
    await page.screenshot({ path: 'test-results/prod-labs-solution-guest.png' });
  });

  test('[PRD-LAB-005] a Python question on a phone, as a guest: Problem, Code and Console tabs, typing shows in the editor, Run works in the browser only', async ({ page }) => {
    const writes = watchWrites(page);
    const free = (await catalog(page)).filter((t) => t.kind === 'python').flatMap((t) => t.challenges.map((c) => ({ t, c })))[0];
    test.skip(!free, 'no Python track is published on this site');
    await page.goto(`/labs/${free.t.slug}/${free.c.slug}`);
    await expect(page.getByRole('heading', { name: free.c.title, level: 1 })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('region', { name: 'Problem' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Code' })).toBeHidden();
    await noSidewaysScroll(page);

    await page.getByRole('tab', { name: 'Code' }).tap();
    const editor = page.locator('.monaco-editor').first();
    await expect(editor).toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => (window as any).monaco.editor.getEditors()[0].setValue(''));
    await editor.tap();                                                               // a finger, then the keyboard: the real input path
    await page.keyboard.type("print('prod labs check')", { delay: 40 });
    await expect(page.locator('.monaco-editor .view-lines').first()).toContainText('prod labs check');
    await page.screenshot({ path: 'test-results/prod-labs-python-code.png' });

    await page.getByRole('button', { name: 'Test samples', exact: true }).tap();       // Pyodide in a Web Worker, sample tests only
    await expect(page.getByRole('tab', { name: 'Console' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('region', { name: 'Test samples' }).getByText(/\d+ of \d+ tests pass/)).toBeVisible({ timeout: 120_000 });
    await noSidewaysScroll(page);
    await page.screenshot({ path: 'test-results/prod-labs-python-run.png' });
    expect(writes).toEqual([]);
  });
});

test.describe('PROD Open Labs, signed in with the saved session (SCP-142)', () => {
  test.setTimeout(180_000);

  test('[PRD-LAB-006] the public catalog holds only published tracks and challenges: no draft ever shows', async ({ page }) => {
    await freshSession(page);
    const tracks = await catalog(page);
    const adminTracks = new Map((await adminList(page, '/labs/tracks')).map((t) => [t.slug, t]));
    const adminChallenges = new Map((await adminList(page, '/labs/challenges')).map((c) => [c.slug, c]));
    for (const t of tracks) {
      expect(adminTracks.get(t.slug)?.status, `track ${t.slug}`).toBe('published');
      for (const c of t.challenges) {
        const row = adminChallenges.get(c.slug);
        expect(row?.status, `challenge ${c.slug}`).toBe('published');
        expect(row?.published, `challenge ${c.slug} has a published copy`).toBeTruthy();
      }
    }
    const shown = new Set(tracks.flatMap((t) => t.challenges.map((c) => c.slug)));
    for (const c of adminChallenges.values()) if (!c.published) expect(shown.has(c.slug), `draft ${c.slug} must not be listed`).toBe(false);
  });

  test('[PRD-LAB-007] a Git lab on a phone: the terminal and the commit graph work in the browser, arrow up recalls, clear keeps the repository', async ({ page }) => {
    const writes = watchWrites(page);
    await freshSession(page);
    const git = (await catalog(page)).find((t) => t.kind === 'git' && t.challenges.length > 0);
    test.skip(!git, 'no Git track is published on this site');
    const c = git!.challenges[0];
    const detail = (await (await page.request.get(`/api/labs/challenges/${c.slug}`)).json()).data;
    await page.goto(`/labs/${git!.slug}/${c.slug}`);
    await expect(page.getByRole('heading', { name: c.title, level: 1 })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('tab', { name: 'Terminal' }).tap();
    const input = page.getByRole('textbox', { name: 'Command' });
    const out = page.getByRole('log', { name: 'Terminal output' });
    const graph = page.getByTestId('repo-graph');
    const type = async (cmd: string) => {
      await input.tap();
      await page.keyboard.type(cmd);
      await page.keyboard.press('Enter');
      await expect(out).toContainText(cmd);
    };

    if (detail.starter?.repo?.initialized === false) {
      await type('git status');
      await expect(out).toContainText('fatal: not a git repository');
      await type('git init');
      await expect(out).toContainText('Initialized empty Git repository');
    }
    await type('echo "checked" > prd-lab-check.txt');
    await type('git add prd-lab-check.txt');
    await type('git commit -m "prod labs check"');
    await expect(graph).toContainText('prod labs check');
    await noSidewaysScroll(page);
    await page.screenshot({ path: 'test-results/prod-labs-git.png', fullPage: true });

    await input.tap();
    await page.keyboard.press('ArrowUp');
    await expect(input).toHaveValue('git commit -m "prod labs check"');
    await input.fill('');
    await page.keyboard.type('clear');
    await page.keyboard.press('Enter');
    await expect(out).not.toContainText('git add prd-lab-check.txt');
    await type('git log --oneline');
    await expect(out).toContainText('prod labs check');                              // the screen was cleared, the repository was not
    expect(writes, 'the terminal must not submit anything').toEqual([]);
  });

  test('[PRD-LAB-008] "Practice this course" shows on exactly the courses with a live track and leads to that track', async ({ page }) => {
    await freshSession(page);
    const tracks = (await catalog(page)).filter((t) => t.courseSlug && t.challenges.length > 0);
    for (const t of tracks) {
      expect((await page.goto(`/courses/${t.courseSlug}`))?.status(), t.courseSlug).toBe(200);
      const link = page.getByTestId('practice-link');
      await expect(link, t.courseSlug).toContainText('Practice this course');
      await expect(link).toHaveAttribute('href', `/labs#${t.slug}`);
    }
    if (tracks[0]) {
      await page.goto(`/courses/${tracks[0].courseSlug}`);
      const link = page.getByTestId('practice-link');
      await link.scrollIntoViewIfNeeded();
      await page.screenshot({ path: 'test-results/prod-labs-practice-link.png' });
      await link.tap();
      await expect(page).toHaveURL(new RegExp(`/labs#${tracks[0].slug}$`));
      await expect(page.locator(`section#${tracks[0].slug}`)).toBeInViewport({ timeout: 15_000 });
    }

    await page.goto('/courses');
    const hrefs = await page.locator('a[href^="/courses/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href') as string));
    const withTrack = new Set(tracks.map((t) => t.courseSlug));
    const other = [...new Set(hrefs.map((h) => h.split(/[/?#]/)[2]))].find((s) => s && !withTrack.has(s));
    if (other) {
      expect((await page.goto(`/courses/${other}`))?.status(), other).toBe(200);
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page.getByTestId('practice-link'), `${other} has no live track`).toHaveCount(0);
    }
  });

  test('[PRD-LAB-009] the Labs card of the admin reports loads, with counts per challenge and no learner names or e-mails', async ({ page }) => {
    const answer = page.waitForResponse((r) => r.url().includes('/api/admin/v1/reports/labs'));
    await page.goto('/admin/reports');
    const res = await answer;
    expect(res.status(), 'is the saved session an admin?').toBe(200);
    const data = (await res.json()).data;
    const card = page.getByRole('region', { name: 'Labs' });
    await expect(card).toBeVisible({ timeout: 30_000 });
    if (data.note) await expect(card).toContainText(data.note);
    for (const r of data.rows) expect(Object.keys(r).sort()).toEqual(['attempts', 'avgHints', 'challenge', 'learners', 'passRate', 'solved', 'status', 'title', 'track']);
    expect(await card.innerText()).not.toMatch(/@/);
    await card.screenshot({ path: 'test-results/prod-labs-report.png' });
  });

  test('[PRD-LAB-010] signed in: every challenge says what its Solution tab may do, and the tab shows it without spending anything', async ({ page }) => {
    test.setTimeout(300_000);
    const writes = watchWrites(page);
    await freshSession(page);
    const tracks = await catalog(page);
    test.skip(tracks.length === 0, 'no labs are published on this site yet');
    const states: string[] = [];
    const all = tracks.flatMap((t) => t.challenges);
    const stateOf: Record<string, string> = {};
    await inBatches(all, 10, async (c) => {
      const res = await page.request.get(`/api/labs/challenges/${c.slug}`);
      expect(res.status(), c.slug).toBe(200);
      const a = (await res.json()).data.solutionAccess;
      expect(ACCESS_STATES, `${c.slug}: ${JSON.stringify(a)}`).toContain(a?.state);
      expect(a.state, `${c.slug}: signed in`).not.toBe('signed-out');
      if (a.state === 'buy' || a.state === 'short') expect(a.price, c.slug).toBe(30);
      if (a.state === 'free') expect(a.freeLeft, c.slug).toBeGreaterThanOrEqual(1);
      stateOf[c.slug] = a.state;
    });
    for (const c of all) states.push(stateOf[c.slug]);
    const t = tracks.find((x) => x.challenges.length > 0)!;
    await page.goto(`/labs/${t.slug}/${t.challenges[0].slug}`);
    await expect(page.getByRole('heading', { name: t.challenges[0].title, level: 1 })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('tablist', { name: 'Question panel' }).getByRole('tab', { name: 'Solution' }).tap();
    await expect(page.getByTestId('solution-gate')).toHaveAttribute('data-state', states[0]);
    await page.screenshot({ path: 'test-results/prod-labs-solution-signed-in.png' });
    expect(writes, 'nothing is unlocked or submitted').toEqual([]);
  });
});
