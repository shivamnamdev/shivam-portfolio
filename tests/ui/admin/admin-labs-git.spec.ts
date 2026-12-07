import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';
import { gradeGit } from '../../../lib/labs/gradeCommands';

// Open Labs slice L4 (SCP-142): authoring a Git challenge by doing it. Real admin sign-in and pages; the labs admin API is an in-test store, but
// its verify answer is computed with the real grader (lib/labs/gradeCommands.ts) on the draft the page saved. Screenshots: .tmp/labs-l4/.
const SHOTS = '.tmp/labs-l4';
const ok = (data: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
const START = { commits: [{ id: 'c1', message: 'Initial commit', parents: [] }], branches: { main: 'c1' }, head: { branch: 'main' }, files: { 'README.md': '# Project\n' } };

function labsApi(page: Page) {
  const sent: { method: string; path: string; body: any; ifMatch: string | null }[] = [];
  const draft = {
    title: 'Merge a feature', difficulty: 'easy', tags: [], points: 10, order: 0, open: false, statementMd: 'Make a feature branch and merge it.', hints: [],
    starter: { repo: START }, solution: { commands: ['git switch -c feature'] },
    checks: [{ id: 't1', name: 'Merged', visibility: 'sample', kind: 'git-state', rule: { type: 'branch-exists', name: 'feature' } }],
  };
  const c: any = { slug: 'merge-feature', status: 'draft', version: 1, trackSlug: 'git-basics', kind: 'git', title: draft.title, draft, published: null, publishedAt: null, hasUnpublishedChanges: true, updatedAt: '2026-12-07T09:00:00.000Z' };
  page.route('**/api/admin/v1/labs/**', async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace('/api/admin/v1', '');
    const body = req.postData() ? JSON.parse(req.postData() as string) : undefined;
    sent.push({ method: req.method(), path, body, ifMatch: req.headers()['if-match'] ?? null });
    if (req.method() === 'PATCH') { c.draft = { ...c.draft, ...body }; c.version += 1; return route.fulfill(ok(c)); }
    if (path.endsWith('/verify')) {
      const graded = gradeGit(c.draft.starter.repo, c.draft.checks, c.draft.solution.commands);
      const results = c.draft.checks.map((k: any, i: number) => ({ id: k.id, name: k.name, visibility: k.visibility, pass: graded[i].pass, actual: graded[i].actual }));
      const passed = results.filter((r: any) => r.pass).length;
      return route.fulfill(ok({ results, passed, total: results.length, allPassed: passed === results.length }));
    }
    return route.fulfill(ok(c));
  });
  return { sent, c };
}
async function typeIn(page: Page, group: string, cmd: string) {
  const g = page.getByRole('group', { name: group });
  await g.getByRole('textbox', { name: 'Command' }).click();
  await page.keyboard.type(cmd);
  await page.keyboard.press('Enter');
  await expect(g.getByRole('log', { name: 'Terminal output' })).toContainText(cmd);
}

test.describe('ADMUI labs Git authoring (L4) @regression', () => {
  test.beforeEach(async () => { test.setTimeout(150_000); requireSignIn(); });

  test('[ADMUI-LAB-GIT-001] the owner builds the starting repository and records the solution by typing commands, picks rules from fields, and the solution passes', async ({ page }) => {
    const api = labsApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/merge-feature');
    await expect(page.getByRole('heading', { level: 1, name: 'Merge a feature' })).toBeVisible();

    const START_GROUP = 'Build the starting repository';
    await typeIn(page, START_GROUP, 'echo "first notes" > notes.txt');
    await typeIn(page, START_GROUP, 'git add .');
    await typeIn(page, START_GROUP, 'git commit -m "Add notes"');
    await expect(page.getByRole('group', { name: START_GROUP }).getByTestId('repo-graph')).toContainText('Add notes');
    await page.getByRole('button', { name: 'Use this as the starting repository' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Starting repository updated' })).toBeVisible();

    const t1 = page.getByRole('group', { name: 'Test 1' });
    await t1.getByLabel(/^Rule/).selectOption('merged');
    await t1.getByRole('textbox', { name: 'Branch', exact: true }).fill('feature');
    await t1.getByRole('textbox', { name: 'Merged into' }).fill('main');
    await page.getByRole('button', { name: 'Add hidden test' }).click();
    const t2 = page.getByRole('group', { name: 'Test 2' });
    await t2.getByLabel(/^Rule/).selectOption('file-contains');
    await t2.getByRole('textbox', { name: 'File' }).fill('notes.txt');
    await t2.getByRole('textbox', { name: 'Text' }).fill('more notes');
    await page.getByRole('button', { name: 'Add hidden test' }).click();
    const t3 = page.getByRole('group', { name: 'Test 3' });
    await t3.getByLabel('What it checks').selectOption('used-command');
    await t3.getByRole('textbox', { name: /^Command/ }).fill('git-merge');

    const SOL = 'Record the solution';
    for (const cmd of ['git switch -c feature', 'echo "more notes" >> notes.txt', 'git commit -am "More notes"', 'git switch main', 'git merge feature']) await typeIn(page, SOL, cmd);
    await expect(page.getByRole('group', { name: SOL }).getByRole('log', { name: 'Terminal output' })).toContainText('Fast-forward');
    await page.getByRole('button', { name: 'Use these commands as the solution' }).click();
    await expect(page.getByLabel('Solution commands (one per line)')).toHaveValue('git switch -c feature\necho "more notes" >> notes.txt\ngit commit -am "More notes"\ngit switch main\ngit merge feature');

    await page.getByRole('button', { name: 'Run my solution against the tests' }).click();
    await expect(page.getByTestId('verify-results').getByText('3 of 3 tests pass, ready to publish')).toBeVisible();
    const patch = api.sent.find((s) => s.method === 'PATCH')!;
    expect(patch.body.starter.repo.commits).toHaveLength(2);
    expect(patch.body.starter.repo.files['notes.txt']).toBe('first notes\n');
    expect(patch.body.checks.map((k: any) => k.rule ?? k.command)).toEqual([{ type: 'merged', branch: 'feature', into: 'main' }, { type: 'file-contains', path: 'notes.txt', text: 'more notes' }, 'git-merge']);
    await page.screenshot({ path: `${SHOTS}/3-admin-git-editor.png`, fullPage: true });

    // a wrong solution is caught by the real grader: an empty feature branch counts as merged, but the file and git merge tests fail
    await page.getByLabel('Solution commands (one per line)').fill('git switch -c feature');
    await page.getByRole('button', { name: 'Run my solution against the tests' }).click();
    await expect(page.getByTestId('verify-results').getByText('1 of 3 tests pass')).toBeVisible();
  });
});
