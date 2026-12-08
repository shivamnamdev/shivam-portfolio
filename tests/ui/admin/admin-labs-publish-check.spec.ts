import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// Publish always publishes; failing tests are shown in the portal (docs/architecture/labs-publish-with-failing-tests.md). Real admin sign-in
// and pages; the labs admin API is an in-test store whose publish answers like the server: published, with the solution's result.
// The /preview/labs mark is rendered on the server from the database and is covered by LABPC-UNIT-004. Screenshots: .tmp/labs-publish-check/.
const SHOTS = '.tmp/labs-publish-check';
const ok = (data: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
const now = '2026-12-08T09:00:00.000Z';

function store(page: Page) {
  const track = { slug: 'py-practice', status: 'published', version: 2, title: 'Python practice', kind: 'python', description: '', order: 0, updatedAt: now };
  const body = {
    title: 'Day 01 worksheet', difficulty: 'easy', tags: [], points: 10, order: 0, open: false, statementMd: 'Print your name.', hints: [],
    starter: { code: '# your code\n' }, solution: { code: "print('Shivam Namdev')\nprint(Shivam)\n" },
    checks: [{ id: 't1', name: 'Prints the expected output', visibility: 'sample', kind: 'stdout', stdin: '1', expected: 'Shivam Namdev', compare: 'trim' }],
  };
  const ch: any = { slug: 'day-01', status: 'draft', version: 1, trackSlug: track.slug, kind: 'python', title: body.title, draft: body, published: null, publishedAt: null, hasUnpublishedChanges: true, updatedAt: now, publishCheck: null };
  page.route('**/api/admin/v1/labs/**', async (route: Route) => {
    const parts = new URL(route.request().url()).pathname.replace('/api/admin/v1/', '').split('/');
    if (parts[1] === 'tracks') return route.fulfill(ok(parts.length === 2 ? { items: [track], nextCursor: null } : track));
    if (parts.length === 2) return route.fulfill(ok({ items: [ch], nextCursor: null }));
    if (parts[3] === 'publish') Object.assign(ch, { status: 'published', published: body, publishedAt: now, hasUnpublishedChanges: false, version: ch.version + 1,
      publishCheck: { at: now, passed: 0, total: 1, failing: ['Prints the expected output'] } });
    return route.fulfill(ok(ch));
  });
}

test.describe('ADMUI labs publish with failing tests @regression', () => {
  test.beforeEach(async () => { test.setTimeout(150_000); requireSignIn(); });

  test('[ADMUI-LAB-PUBCHK-001] Publish says it publishes either way; a failing solution is published and the editor and the track list show how many tests fail', async ({ page }) => {
    store(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/day-01');
    await expect(page.getByRole('heading', { name: 'Day 01 worksheet', level: 1 })).toBeVisible();
    await expect(page.getByTestId('publish-check')).toHaveCount(0);                                    // a draft never shows a result

    await page.getByRole('button', { name: 'Publish' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('the challenge is published either way');
    await expect(dialog).not.toContainText('refused');
    await dialog.screenshot({ path: `${SHOTS}/1-publish-dialog.png` });
    await dialog.getByRole('button', { name: 'Publish' }).click();

    await expect(page.getByRole('status').filter({ hasText: 'Published' })).toBeVisible();
    const warning = page.getByTestId('publish-check');
    await expect(warning).toHaveText('Published. 1 of 1 test fails with your solution: Prints the expected output. Learners may not be able to pass it: fix the test or the solution and publish again.');
    await expect(warning).toHaveAttribute('role', 'alert');
    await page.screenshot({ path: `${SHOTS}/2-editor-warning.png` });

    await page.goto('/admin/labs');
    await page.getByRole('button', { name: 'Python practice' }).click();
    const panel = page.getByRole('region', { name: 'Track py-practice' });
    const mark = panel.getByTestId('publish-check-mark');
    await expect(mark).toHaveText('⚠ 1 of 1 test fails');
    await expect(mark).toHaveAttribute('title', /Prints the expected output/);
    await panel.screenshot({ path: `${SHOTS}/3-track-list-mark.png` });
  });
});
