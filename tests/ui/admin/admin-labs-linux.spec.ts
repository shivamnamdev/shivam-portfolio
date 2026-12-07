import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';
import { gradeLinux } from '../../../lib/labs/gradeCommands';

// Open Labs slice L5 (SCP-142): authoring a Linux challenge by doing it. Real admin sign-in and pages; the labs admin API is an in-test store, but
// its verify answer is computed with the real grader (lib/labs/gradeCommands.ts) on the draft the page saved. Screenshots: .tmp/labs-l5/.
const SHOTS = '.tmp/labs-l5';
const ok = (data: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });

function labsApi(page: Page) {
  const sent: { method: string; path: string; body: any }[] = [];
  const draft = {
    title: 'Tidy the reports', difficulty: 'easy', tags: [], points: 10, order: 0, open: false, statementMd: 'Move the reports into a folder.', hints: [],
    starter: { tree: { dir: { home: { dir: { learner: { dir: {} } } } } }, cwd: '/home/learner' }, solution: { commands: ['mkdir projects'] },
    checks: [{ id: 't1', name: 'Folder', visibility: 'sample', kind: 'fs-state', rule: { type: 'is-dir', path: '/home/learner/projects' } }],
  };
  const c: any = { slug: 'tidy-reports', status: 'draft', version: 1, trackSlug: 'linux-basics', kind: 'linux', title: draft.title, draft, published: null, publishedAt: null, hasUnpublishedChanges: true, updatedAt: '2026-12-07T09:00:00.000Z' };
  page.route('**/api/admin/v1/labs/**', async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace('/api/admin/v1', '');
    const body = req.postData() ? JSON.parse(req.postData() as string) : undefined;
    sent.push({ method: req.method(), path, body });
    if (req.method() === 'PATCH') { c.draft = { ...c.draft, ...body }; c.version += 1; return route.fulfill(ok(c)); }
    if (path.endsWith('/verify')) {
      const graded = gradeLinux(c.draft.starter, c.draft.checks, c.draft.solution.commands);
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

test.describe('ADMUI labs Linux authoring (L5) @regression', () => {
  test.beforeEach(async () => { test.setTimeout(150_000); requireSignIn(); });

  test('[ADMUI-LAB-LINUX-001] the owner builds the starting files and records the solution by typing commands, picks rules from fields, and the solution passes', async ({ page }) => {
    const api = labsApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/tidy-reports');
    await expect(page.getByRole('heading', { level: 1, name: 'Tidy the reports' })).toBeVisible();

    const START_GROUP = 'Build the starting files';
    await typeIn(page, START_GROUP, 'echo "sales up" > jan-report.txt');
    await typeIn(page, START_GROUP, 'echo "sales down" > feb-report.txt');
    await typeIn(page, START_GROUP, 'echo "keep me" > notes.txt');
    await expect(page.getByRole('group', { name: START_GROUP }).getByTestId('file-tree')).toContainText('feb-report.txt');
    await page.getByRole('button', { name: 'Use these as the starting files' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Starting files updated (the learner starts in /home/learner)' })).toBeVisible();

    const t1 = page.getByRole('group', { name: 'Test 1' });
    await t1.getByLabel(/^Rule/).selectOption('is-dir');
    await t1.getByRole('textbox', { name: /^Path/ }).fill('/home/learner/reports');
    await page.getByRole('button', { name: 'Add hidden test' }).click();
    const t2 = page.getByRole('group', { name: 'Test 2' });
    await t2.getByLabel(/^Rule/).selectOption('file-contains');
    await t2.getByRole('textbox', { name: /^Path/ }).fill('/home/learner/reports/feb-report.txt');
    await t2.getByRole('textbox', { name: 'Text' }).fill('sales down');
    await page.getByRole('button', { name: 'Add hidden test' }).click();
    const t3 = page.getByRole('group', { name: 'Test 3' });
    await t3.getByLabel(/^Rule/).selectOption('absent');
    await t3.getByRole('textbox', { name: /^Path/ }).fill('/home/learner/jan-report.txt');

    const SOL = 'Record the solution';
    for (const cmd of ['mkdir reports', 'mv *-report.txt reports', 'ls reports']) await typeIn(page, SOL, cmd);
    await expect(page.getByRole('group', { name: SOL }).getByRole('log', { name: 'Terminal output' })).toContainText('feb-report.txt\njan-report.txt');
    await page.getByRole('button', { name: 'Use these commands as the solution' }).click();
    await expect(page.getByLabel('Solution commands (one per line)')).toHaveValue('mkdir reports\nmv *-report.txt reports\nls reports');

    await page.getByRole('button', { name: 'Run my solution against the tests' }).click();
    await expect(page.getByTestId('verify-results').getByText('3 of 3 tests pass, ready to publish')).toBeVisible();
    const patch = api.sent.find((s) => s.method === 'PATCH')!;
    expect(patch.body.starter.cwd).toBe('/home/learner');
    expect(patch.body.starter.tree.dir.home.dir.learner.dir['notes.txt']).toEqual({ file: 'keep me\n' });
    expect(patch.body.checks.map((k: any) => k.rule)).toEqual([
      { type: 'is-dir', path: '/home/learner/reports' }, { type: 'file-contains', path: '/home/learner/reports/feb-report.txt', text: 'sales down' }, { type: 'absent', path: '/home/learner/jan-report.txt' },
    ]);
    await page.screenshot({ path: `${SHOTS}/3-admin-linux-editor.png`, fullPage: true });

    // a wrong solution is caught by the real grader: copying leaves the January report behind
    await page.getByLabel('Solution commands (one per line)').fill('mkdir reports\ncp *-report.txt reports');
    await page.getByRole('button', { name: 'Run my solution against the tests' }).click();
    await expect(page.getByTestId('verify-results').getByText('2 of 3 tests pass')).toBeVisible();
  });
});
