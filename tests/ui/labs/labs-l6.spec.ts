import { test, expect, type Page, type Route } from '@playwright/test';

// Open Labs slice L6 (SCP-142): a Git lab that starts in an empty folder (the imported course labs), the /labs#{track} anchor the
// "Practice this course" link points to, and the course page without a practice track. Pages, terminal, simulator and graph are real; the learner
// labs API is an in-test store until SQL 11a and 11b are on QA. Screenshots: .tmp/labs-l6/.
const SHOTS = '.tmp/labs-l6';
const ok = (data: unknown, extra: Record<string, unknown> = {}) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...extra }) });
const EMPTY = { commits: [], branches: {}, head: { branch: 'main' }, files: {}, initialized: false };
const CH = {
  slug: 'git-course-day-01', trackSlug: 'git-course-git-practice', kind: 'git', title: 'Day 01: First repository', difficulty: 'easy', tags: [], points: 10, open: true,
  statementMd: 'Start a repository, add a README.md and commit it with a message that mentions "initial".', starter: { repo: EMPTY },
  tests: [{ id: 't1', name: 'On branch main', visibility: 'sample' }, { id: 't2', name: 'A commit mentions "initial"', visibility: 'hidden' }],
  samples: [{ id: 't1', name: 'On branch main', visibility: 'sample', kind: 'git-state', rule: { type: 'head-on', branch: 'main' } }],
  hintCount: 0, hasSolution: true, history: [],
};
const ch = (slug: string, title: string) => ({ slug, title, difficulty: 'easy', points: 10, tags: [], open: false });
const TRACKS = [
  { slug: 'python-basics', title: 'Python basics', kind: 'python', description: 'Start here', challenges: Array.from({ length: 8 }, (_, i) => ch(`py-${i}`, `Python challenge ${i + 1}`)) },
  { slug: 'linux-basics', title: 'Linux basics', kind: 'linux', description: '', challenges: Array.from({ length: 8 }, (_, i) => ch(`lx-${i}`, `Linux challenge ${i + 1}`)) },
  { slug: 'git-course-git-practice', title: 'Git Course practice', kind: 'git', description: 'Practice for the Git Course course, imported from its labs.', courseSlug: 'git-course', challenges: [{ ...ch('git-course-day-01', 'Day 01: First repository'), open: true }] },
];

function api(page: Page) {
  const submits: any[] = [];
  page.route('**/api/labs/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/labs/tracks') return route.fulfill(ok(TRACKS, { signedIn: false }));
    if (path === `/api/labs/challenges/${CH.slug}`) return route.fulfill(ok(CH, { signedIn: false }));
    if (path === `/api/labs/challenges/${CH.slug}/submit`) {
      const body = JSON.parse(route.request().postData() as string);
      submits.push(body);
      return route.fulfill(ok({ results: [{ id: 't1', name: 'On branch main', visibility: 'sample', pass: true }, { id: 't2', name: 'A commit mentions "initial"', visibility: 'hidden', pass: true }], passed: 2, total: 2, score: 10, allPassed: true, saved: false, canViewSolution: false }));
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false,"error":"not found"}' });
  });
  return submits;
}
async function type(page: Page, cmd: string) {
  await page.getByRole('textbox', { name: 'Command' }).click();
  await page.keyboard.type(cmd);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('log', { name: 'Terminal output' })).toContainText(cmd);
}

test.describe('Open Labs import follow-ups (L6) @regression', () => {
  test('[LAB-GIT-UI-INIT-001] a lab from an empty folder: git refuses until git init, then the first commit appears in the graph and the log is submitted', async ({ page }) => {
    const submits = api(page);
    await page.goto(`/labs/${CH.trackSlug}/${CH.slug}`);
    await expect(page.getByRole('heading', { name: CH.title, level: 1 })).toBeVisible();
    const graph = page.getByTestId('repo-graph');
    const out = page.getByRole('log', { name: 'Terminal output' });
    await expect(graph).toContainText('Not a git repository yet. Run git init to start one.');

    await type(page, 'git status');
    await expect(out).toContainText('fatal: not a git repository');
    await type(page, 'git init');
    await expect(out).toContainText('Initialized empty Git repository in /repo/.git/');
    await expect(graph).toContainText('No commits yet on main');
    await type(page, 'echo "# My project" > README.md');
    await type(page, 'git add README.md');
    await type(page, 'git status');
    await expect(out).toContainText('No commits yet');
    await type(page, 'git commit -m "Initial commit"');
    await expect(out).toContainText(/\[main [0-9a-f]{7}\] Initial commit/);
    await expect(graph).toContainText('Initial commit');
    await expect(graph).toContainText('HEAD → main');
    await page.screenshot({ path: `${SHOTS}/1-git-empty-folder.png`, fullPage: true });

    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await expect(page.getByTestId('lab-submit-result').getByText('All tests pass!')).toBeVisible();
    expect(submits[0].commands).toEqual(['git status', 'git init', 'echo "# My project" > README.md', 'git add README.md', 'git status', 'git commit -m "Initial commit"']);
  });

  test('[LAB-PRACTICE-UI-001] /labs#{track}, where "Practice this course" points, scrolls to that track once the list has loaded', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    api(page);
    await page.goto('/labs#git-course-git-practice');
    const section = page.locator('section#git-course-git-practice');
    await expect(section.getByRole('heading', { name: 'Git Course practice' })).toBeVisible();
    await expect(section).toBeInViewport();
    await expect(page.locator('section#python-basics')).not.toBeInViewport();       // the first track is scrolled past
  });

  test('[LAB-PRACTICE-UI-002] a course page shows "Practice this course" exactly when a live lab track belongs to the course, and it leads to that track', async ({ page, request }) => {
    // Follows the QA data: the real public catalog says whether git-beginner-batch-1 has a live practice track (it has, since the owner published the imported labs).
    const COURSE = 'git-beginner-batch-1';
    const tracks = (await (await request.get('/api/labs/tracks')).json()).data as { slug: string; courseSlug?: string; challenges: unknown[] }[];
    const live = tracks.find((t) => t.courseSlug === COURSE && t.challenges.length > 0);
    const res = await page.goto(`/courses/${COURSE}`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1').first()).toBeVisible();
    const link = page.getByTestId('practice-link');
    if (!live) { await expect(link).toHaveCount(0); return; }
    await expect(link).toContainText('Practice this course');
    await expect(link).toHaveAttribute('href', `/labs#${live.slug}`);
    await link.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/4-course-practice-link.png` });
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/labs#${live.slug}$`));
    await expect(page.locator(`section#${live.slug}`)).toBeInViewport({ timeout: 15000 });
  });
});

// SCP-145: a statement line with no space in it (the course worksheets' "=====" dividers) pushed the page sideways on a phone.
test('[LAB-UI-WRAP-001] on a phone a statement with a long unbroken line wraps and the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const long = { ...CH, kind: 'python', trackSlug: 'python-basics', starter: { code: '# write here\n' }, samples: [], tests: [{ id: 't1', name: 'Output', visibility: 'hidden' }],
    statementMd: `Level 1\n${'='.repeat(42)}\nQ1. Print "Hello" 5 times.\nhttps://example.com/${'a'.repeat(80)}` };
  await page.route('**/api/labs/**', (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/labs/tracks') return route.fulfill(ok(TRACKS, { signedIn: false }));
    return route.fulfill(ok(long, { signedIn: false }));
  });
  await page.goto(`/labs/python-basics/${CH.slug}`);
  const problem = page.getByRole('region', { name: 'Problem' });
  await expect(problem.getByText('Q1. Print "Hello" 5 times.')).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'the page must not scroll sideways').toBeLessThanOrEqual(1);
  await page.screenshot({ path: `${SHOTS}/5-phone-long-line.png` });
});
