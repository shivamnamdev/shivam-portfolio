import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// Starting files and file checks in the Labs editor (docs/architecture/labs-multi-file.md, SCP-152). Real admin sign-in and pages; the labs admin API is an
// in-test store that records what the editor saves. Screenshots: .tmp/labs-files/.
const SHOTS = '.tmp/labs-files';
const ok = (data: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
const now = '2026-12-14T09:00:00.000Z';

function store(page: Page) {
  const sent: { method: string; body: any }[] = [];
  const track = { slug: 'py-practice', status: 'published', version: 2, title: 'Python practice', kind: 'python', description: '', order: 0, updatedAt: now };
  const body = {
    title: 'Count lines', difficulty: 'easy', tags: [], points: 10, order: 0, open: false, statementMd: 'Count the lines of data.txt.', hints: [],
    starter: { code: '# read data.txt\n' }, solution: { code: 'print(len(open("data.txt").read().split()))' },
    checks: [{ id: 't1', name: 'Prints 3', visibility: 'sample', kind: 'stdout', expected: '3', compare: 'trim' }],
  };
  const ch: any = { slug: 'count-lines', status: 'draft', version: 1, trackSlug: track.slug, kind: 'python', title: body.title, draft: body, published: null, publishedAt: null, hasUnpublishedChanges: true, updatedAt: now };
  page.route('**/api/admin/v1/labs/**', async (route: Route) => {
    const req = route.request();
    const parts = new URL(req.url()).pathname.replace('/api/admin/v1/', '').split('/');
    const payload = req.postData() ? JSON.parse(req.postData() as string) : undefined;
    sent.push({ method: req.method(), body: payload });
    if (parts[1] === 'tracks') return route.fulfill(ok(parts.length === 2 ? { items: [track], nextCursor: null } : track));
    if (parts.length === 2) return route.fulfill(ok({ items: [ch], nextCursor: null }));
    if (req.method() === 'PATCH') { ch.draft = { ...ch.draft, ...payload }; ch.version += 1; }
    return route.fulfill(ok(ch));
  });
  return sent;
}

test.describe('ADMUI labs starting files and file checks @regression', () => {
  test.beforeEach(async () => { test.setTimeout(150_000); requireSignIn(); });

  test('[ADMUI-LAB-FILES-001] the author adds a starting file, a test with its own file and a File written test, and saves them', async ({ page }) => {
    const sent = store(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/count-lines');
    await expect(page.getByRole('heading', { name: 'Count lines', level: 1 })).toBeVisible();
    const starting = page.getByRole('group', { name: 'Starting files' });
    await starting.getByRole('button', { name: 'Add a file' }).click();
    await starting.getByLabel('File name').fill('data.txt');
    await starting.getByLabel('Text of the file').fill('a\nb\nc\n');
    await expect(starting.getByText('1 of 5 files')).toBeVisible();
    await starting.screenshot({ path: `${SHOTS}/5-admin-starting-files.png` });

    const t1 = page.getByRole('group', { name: 'Test 1' });
    await t1.getByText(/Files for this test only/).click();
    const own = t1.getByRole('group', { name: 'Files for test 1' });
    await own.getByRole('button', { name: 'Add a file' }).click();
    await own.getByLabel('File name').fill('data.txt');
    await own.getByLabel('Text of the file').fill('x\ny\n');

    await page.getByRole('button', { name: 'Add hidden test' }).click();
    const t2 = page.getByRole('group', { name: 'Test 2' });
    await t2.getByLabel('What it checks').selectOption('file');
    await t2.getByLabel('File the program writes').fill('count.txt');
    await t2.getByLabel('Expected text of the file').fill('3');
    await t2.screenshot({ path: `${SHOTS}/6-admin-file-test.png` });

    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect.poll(() => sent.find((s) => s.method === 'PATCH')?.body).toMatchObject({
      starter: { code: '# read data.txt\n', files: { 'data.txt': 'a\nb\nc\n' } },
      checks: [{ kind: 'stdout', files: { 'data.txt': 'x\ny\n' } }, { kind: 'file', visibility: 'hidden', path: 'count.txt', expected: '3', compare: 'trim' }],
    });
  });

  test('[ADMUI-LAB-FILES-002] a bad file name is stopped before saving', async ({ page }) => {
    const sent = store(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/count-lines');
    const starting = page.getByRole('group', { name: 'Starting files' });
    await starting.getByRole('button', { name: 'Add a file' }).click();
    await starting.getByLabel('File name').fill('../secret.txt');
    await expect(page.getByRole('alert').filter({ hasText: 'Files: ../secret.txt' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save draft' })).toBeDisabled();
    expect(sent.filter((s) => s.method === 'PATCH')).toHaveLength(0);
  });
});
