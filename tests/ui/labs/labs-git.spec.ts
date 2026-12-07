import { test, expect, type Page, type Route } from '@playwright/test';

// Open Labs slice L4 (SCP-142): the learner Git workspace, driven by typing into the real terminal. The pages, the terminal, the simulator and the
// commit graph are real; the learner labs API (/api/labs/**) is answered by an in-test store until SQL 11a and 11b are on QA. Screenshots: .tmp/labs-l4/.
const SHOTS = '.tmp/labs-l4';
const ok = (data: unknown, extra: Record<string, unknown> = {}) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...extra }) });
const START = { commits: [{ id: 'c1', message: 'Initial commit', parents: [] }], branches: { main: 'c1' }, head: { branch: 'main' }, files: { 'README.md': '# Project\n' } };
const CH = {
  slug: 'make-branch', trackSlug: 'git-basics', kind: 'git', title: 'Start a feature branch', difficulty: 'easy', tags: [], points: 10, open: true,
  statementMd: 'Create a branch called feature, commit a file notes.txt on it, and merge it into main.', starter: { repo: START },
  tests: [{ id: 't1', name: 'Branch made', visibility: 'sample' }, { id: 't2', name: 'Merged', visibility: 'hidden' }],
  samples: [{ id: 't1', name: 'Branch made', visibility: 'sample', kind: 'git-state', rule: { type: 'branch-exists', name: 'feature' } }],
  hintCount: 0, hasSolution: true, history: [],
};
const TRACKS = [{ slug: 'git-basics', title: 'Git basics', kind: 'git', description: '', challenges: [{ slug: 'make-branch', title: 'Start a feature branch', difficulty: 'easy', points: 10, tags: [], open: true }] }];

function api(page: Page) {
  const submits: any[] = [];
  page.route('**/api/labs/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/labs/tracks') return route.fulfill(ok(TRACKS, { signedIn: false }));
    if (path === '/api/labs/challenges/make-branch') return route.fulfill(ok(CH, { signedIn: false }));
    if (path === '/api/labs/challenges/make-branch/submit') {
      const body = JSON.parse(route.request().postData() as string);
      submits.push(body);
      const merged = body.commands.some((c: string) => c.startsWith('git merge'));
      return route.fulfill(ok({ results: [{ id: 't1', name: 'Branch made', visibility: 'sample', pass: true }, { id: 't2', name: 'Merged', visibility: 'hidden', pass: merged }], passed: merged ? 2 : 1, total: 2, score: merged ? 10 : 5, allPassed: merged, saved: false, canViewSolution: false }));
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false,"error":"not found"}' });
  });
  return submits;
}
async function type(page: Page, cmd: string) {
  const input = page.getByRole('textbox', { name: 'Command' });
  await input.click();
  await page.keyboard.type(cmd);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('log', { name: 'Terminal output' })).toContainText(cmd);
}

test.describe('Open Labs Git workspace (L4) @regression', () => {
  test('[LAB-GIT-UI-001] a guest types git commands, sees the graph change, runs the samples, submits the command log, and keeps it after a reload', async ({ page }) => {
    const submits = api(page);
    await page.goto('/labs/git-basics/make-branch');
    await expect(page.getByRole('heading', { name: 'Start a feature branch', level: 1 })).toBeVisible();
    await expect(page.getByText('Branch feature exists')).toBeVisible();                       // the sample test in plain words
    const graph = page.getByTestId('repo-graph');
    await expect(graph).toContainText('HEAD → main');

    await type(page, 'git switch -c feature');
    await expect(page.getByRole('log', { name: 'Terminal output' })).toContainText("Switched to a new branch 'feature'");
    await expect(graph).toContainText('HEAD → feature');
    await type(page, 'echo "my notes" > notes.txt');
    await type(page, 'git add notes.txt');
    await type(page, 'git commit -m "Add notes"');
    await expect(page.getByRole('log', { name: 'Terminal output' })).toContainText(/\[feature [0-9a-f]{7}\] Add notes/);
    await expect(graph).toContainText('Add notes');
    await type(page, 'git rebase main');                                                      // not in this lab: a clear refusal, nothing breaks
    await expect(page.getByRole('log', { name: 'Terminal output' })).toContainText("'rebase' is not a git command in this lab");

    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Run (sample tests)' }).getByText('1 of 1 tests pass')).toBeVisible();
    await page.getByRole('tab', { name: 'Files' }).click();
    await expect(page.getByRole('list', { name: 'Files' })).toContainText('notes.txt');

    await type(page, 'git switch main');
    await type(page, 'git merge feature');
    await expect(page.getByRole('log', { name: 'Terminal output' })).toContainText('Fast-forward');
    await page.screenshot({ path: `${SHOTS}/1-git-workspace.png`, fullPage: true });
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await expect(page.getByTestId('lab-submit-result').getByText('All tests pass!')).toBeVisible();
    expect(submits).toHaveLength(1);
    expect(submits[0].code).toBeUndefined();
    expect(submits[0].commands).toEqual(['git switch -c feature', 'echo "my notes" > notes.txt', 'git add notes.txt', 'git commit -m "Add notes"', 'git rebase main', 'git switch main', 'git merge feature']);

    await page.reload();
    await expect(page.getByRole('log', { name: 'Terminal output' })).toContainText('Fast-forward');   // the log is kept in the browser and replayed
    await page.getByRole('tab', { name: 'Commit graph' }).click();
    await expect(page.getByTestId('repo-graph')).toContainText('HEAD → main');
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByRole('log', { name: 'Terminal output' })).not.toContainText('git switch');
    await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeDisabled();           // nothing to submit after a reset
  });

  test('[LAB-GIT-UI-002] the arrow keys bring back earlier commands; clear empties the screen but keeps the work', async ({ page }) => {
    api(page);
    await page.goto('/labs/git-basics/make-branch');
    await type(page, 'git branch feature');
    await type(page, 'git status');
    const input = page.getByRole('textbox', { name: 'Command' });
    await input.press('ArrowUp');
    await expect(input).toHaveValue('git status');
    await input.press('ArrowUp');
    await expect(input).toHaveValue('git branch feature');
    await input.press('ArrowDown');
    await expect(input).toHaveValue('git status');
    await input.fill('clear');
    await input.press('Enter');
    await expect(page.getByRole('log', { name: 'Terminal output' })).not.toContainText('git status');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Run (sample tests)' }).getByText('1 of 1 tests pass')).toBeVisible();
  });

  test('[LAB-GIT-UI-003] on a phone the Terminal tab holds the terminal and the graph; typing works there', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    api(page);
    await page.goto('/labs/git-basics/make-branch');
    await page.getByRole('tab', { name: 'Terminal' }).tap().catch(() => page.getByRole('tab', { name: 'Terminal' }).click());
    await type(page, 'git switch -c feature');
    await expect(page.getByTestId('repo-graph')).toContainText('HEAD → feature');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/2-git-phone.png` });
  });
});
