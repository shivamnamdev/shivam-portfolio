import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// Open Labs slice L2 (SCP-142): the Labs screens, driven by tapping and typing. The real admin pages and sign-in are used; only the labs API
// (/api/admin/v1/labs/**) is answered by an in-test store, because the QA database needs SQL step 11a before the real API can save labs.
// The real API is covered by tests/api/admin-api-labs.spec.ts. Screenshots for the owner go to .tmp/labs-l2/.
const SHOTS = '.tmp/labs-l2';
const alertBox = (page: Page) => page.locator('[role=alert]:not(#__next-route-announcer__)');
const ok = (data: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });

type Sent = { method: string; path: string; body: unknown; ifMatch: string | null };
function labsApi(page: Page) {
  const sent: Sent[] = [];
  const now = '2026-12-07T09:00:00.000Z';
  const tracks: Record<string, any> = { 'python-basics': { slug: 'python-basics', status: 'published', version: 1, title: 'Python basics', kind: 'python', description: 'Start here', order: 0, updatedAt: now } };
  const add = {
    title: 'Add two numbers', difficulty: 'easy', tags: ['math'], points: 10, order: 0, open: true, statementMd: 'Read two numbers and print their sum.', hints: ['Use int()'],
    starter: { code: '# your code\n' }, solution: { code: 'a = int(input())\nb = int(input())\nprint(a + b)\n' },
    checks: [
      { id: 't1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: '2\n3', expected: '5', compare: 'trim' },
      { id: 't2', name: 'Big numbers', visibility: 'hidden', kind: 'stdout', stdin: '40\n2', expected: 'HIDDEN-ANSWER-42', compare: 'trim' },
    ],
  };
  const challenges: Record<string, any> = {
    'add-two': { slug: 'add-two', status: 'published', version: 3, trackSlug: 'python-basics', kind: 'python', title: add.title, draft: add, published: add, publishedAt: now, hasUnpublishedChanges: false, updatedAt: now },
  };
  const view = (c: any) => ({ ...c, title: c.draft.title, hasUnpublishedChanges: JSON.stringify(c.draft) !== JSON.stringify(c.published) });
  page.route('**/api/admin/v1/labs/**', async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace('/api/admin/v1', '');
    const body = req.postData() ? JSON.parse(req.postData() as string) : undefined;
    sent.push({ method: req.method(), path, body, ifMatch: req.headers()['if-match'] ?? null });
    const parts = path.split('/').filter(Boolean);   // labs, tracks|challenges, slug?, action?
    if (parts[1] === 'tracks') {
      if (parts.length === 2 && req.method() === 'GET') return route.fulfill(ok({ items: Object.values(tracks), nextCursor: null }));
      if (parts.length === 2) { tracks[body.slug] = { ...body, status: 'draft', version: 1, updatedAt: now }; return route.fulfill(ok(tracks[body.slug], 201)); }
      const t = tracks[parts[2]];
      if (req.method() === 'PATCH') { Object.assign(t, body, { version: t.version + 1 }); return route.fulfill(ok(t)); }
      return route.fulfill(ok(t));
    }
    if (parts.length === 2 && req.method() === 'GET') return route.fulfill(ok({ items: Object.values(challenges).filter((c) => c.trackSlug === url.searchParams.get('trackSlug')).map(view), nextCursor: null }));
    if (parts.length === 2) {
      const { slug, trackSlug, ...draft } = body;
      challenges[slug] = { slug, status: 'draft', version: 1, trackSlug, kind: tracks[trackSlug].kind, draft, published: null, publishedAt: null, updatedAt: now };
      return route.fulfill(ok(view(challenges[slug]), 201));
    }
    const c = challenges[parts[2]];
    if (!c) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'not_found', message: 'challenge not found' } }) });
    if (req.method() === 'PATCH') { c.draft = { ...c.draft, ...body }; c.version += 1; return route.fulfill(ok(view(c))); }
    if (parts[3] === 'verify') {
      const results = c.draft.checks.map((k: any) => ({ id: k.id, name: k.name, visibility: k.visibility, pass: k.name !== 'Will fail', ...(k.name === 'Will fail' ? { actual: '6\n' } : {}) }));
      const passed = results.filter((r: any) => r.pass).length;
      return route.fulfill(ok({ results, passed, total: results.length, allPassed: passed === results.length }));
    }
    if (parts[3] === 'publish') { c.published = c.draft; c.status = 'published'; c.publishedAt = now; c.version += 1; return route.fulfill(ok(view(c))); }
    return route.fulfill(ok(view(c)));
  });
  return { sent, challenges };
}

test.describe('ADMUI labs (L2) @regression', () => {
  test.beforeEach(async () => { test.setTimeout(150_000); requireSignIn(); });

  test('[ADMUI-LAB-001] the owner opens Labs from the sidebar, picks a track, sees its challenges and creates a new one from the working example', async ({ page }) => {
    const api = labsApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/overview');
    await page.getByRole('link', { name: 'Labs', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Labs' })).toBeVisible();
    await page.getByRole('button', { name: 'Python basics' }).click();
    const panel = page.getByRole('region', { name: 'Track python-basics' });
    await expect(panel.getByRole('link', { name: 'Add two numbers' })).toBeVisible();
    await expect(panel.getByText('2 (1 hidden)')).toBeVisible();
    await expect(panel.getByText('Open to everyone')).toHaveCount(0);   // every lab is open: the column is gone (labs-open-and-solution-points.md)
    await page.screenshot({ path: `${SHOTS}/1-labs-tracks.png`, fullPage: true });

    const form = page.getByRole('form', { name: 'New challenge' });
    await form.getByLabel('New challenge title').pressSequentially('Greet a learner');
    await expect(form.getByLabel('Slug')).toHaveValue('greet-a-learner');
    await form.getByRole('button', { name: 'Create challenge' }).click();
    await expect(page).toHaveURL(/\/admin\/labs\/greet-a-learner$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Greet a learner' })).toBeVisible();
    const created = api.sent.find((s) => s.method === 'POST' && s.path === '/labs/challenges')?.body as Record<string, any>;
    expect(created).toMatchObject({ slug: 'greet-a-learner', trackSlug: 'python-basics', title: 'Greet a learner' });
    expect(created.checks.map((c: any) => c.visibility)).toEqual(['sample', 'hidden']);
    expect(created.solution.code).toContain('print(');
  });

  test('[LABPAT-UI-002] choosing Pattern compare explains the placeholders and saves the mode', async ({ page }) => {
    const api = labsApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/add-two');
    const t1 = page.getByRole('group', { name: 'Test 1' });
    await t1.getByLabel('How to compare').selectOption('pattern');
    await expect(t1.getByText('Write {name}, {age:int}')).toBeVisible();
    await t1.getByLabel('Expected output').fill('{total:int}');
    await t1.screenshot({ path: `${SHOTS}/pattern-editor.png` });
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect.poll(() => api.sent.find((s) => s.method === 'PATCH')?.body).toMatchObject({ checks: [{ compare: 'pattern', expected: '{total:int}' }, { compare: 'trim' }] });
  });

  test('[LABCODE-UI-002] adding a rule about the code makes it a sample and saves the rule', async ({ page }) => {
    const api = labsApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/add-two');
    await page.getByRole('button', { name: 'Add hidden test' }).click();
    const t3 = page.getByRole('group', { name: 'Test 3' });
    await t3.getByLabel('Name').fill('Do not use sum');
    await t3.getByLabel('What it checks').selectOption('code');
    await expect(t3.getByLabel('Shown to learners')).toHaveValue('sample');
    await expect(t3.getByLabel('Shown to learners')).toBeDisabled();
    await t3.getByLabel(/^Rule/).selectOption('never-calls');
    await t3.getByLabel(/^Name \(for example/).fill('sum');
    await t3.screenshot({ path: `${SHOTS}/code-rule-editor.png` });
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect.poll(() => (api.sent.find((s) => s.method === 'PATCH')?.body as any)?.checks?.[2]).toMatchObject({ kind: 'code', visibility: 'sample', rule: { type: 'never-calls', name: 'sum' } });
  });

  test('[LABFILL-UI-001] Fill expected output runs the solution and fills the tests without saving', async ({ page }) => {
    const api = labsApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/add-two');
    const t1 = page.getByRole('group', { name: 'Test 1' });
    const t2 = page.getByRole('group', { name: 'Test 2' });
    await t1.getByLabel('Expected output').fill('');
    await t2.getByLabel(/^Input/).fill('seven\n1');
    await page.getByRole('button', { name: 'Fill expected output from my solution' }).click();
    const note = page.getByTestId('fill-note');
    await expect(note).toContainText('Filled: Sample 1.', { timeout: 90_000 });
    await expect(note).toContainText('Left Big numbers as it was: your solution stopped with ValueError');
    await expect(t1.getByLabel('Expected output')).toHaveValue('5');
    await expect(t2.getByLabel('Expected output')).toHaveValue('HIDDEN-ANSWER-42');
    expect(api.sent.filter((s) => s.method === 'PATCH')).toHaveLength(0);
    await page.getByRole('region', { name: 'Tests' }).screenshot({ path: `${SHOTS}/fill-expected.png` });
  });

  test('[ADMUI-LAB-002] editing: unsaved edits block Publish; Run my solution saves only the changes with the version, then shows each test; Publish asks first', async ({ page }) => {
    const api = labsApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/add-two');
    await expect(page.getByRole('heading', { level: 1, name: 'Add two numbers' })).toBeVisible();
    const preview = page.getByTestId('learner-preview');
    await expect(preview.getByText('Read two numbers and print their sum.')).toBeVisible();
    await expect(preview).not.toContainText('HIDDEN-ANSWER-42');
    await expect(preview).not.toContainText('Use int()');
    await expect(preview).toContainText('Big numbers (hidden)');

    const about = page.getByRole('region', { name: 'About' });
    await about.getByLabel('Title').fill('Add two whole numbers');
    await expect(page.getByText('Unsaved edits on this page')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled();
    await page.getByRole('button', { name: 'Add hidden test' }).click();
    const t3 = page.getByRole('group', { name: 'Test 3' });
    await t3.getByLabel('Name').fill('Will fail');
    await t3.getByLabel(/^Input/).fill('3\n3');
    await t3.getByLabel('Expected output').fill('7');
    await page.getByRole('button', { name: 'Run my solution against the tests' }).click();
    const results = page.getByTestId('verify-results');
    await expect(results.getByText('2 of 3 tests pass')).toBeVisible();
    await expect(results.getByText('Fail: Will fail')).toBeVisible();
    await expect(results.getByText(/Got: 6/)).toBeVisible();
    const patch = api.sent.find((s) => s.method === 'PATCH');
    expect(patch?.ifMatch).toBe('3');
    expect(Object.keys(patch?.body as object).sort()).toEqual(['checks', 'title']);
    await page.screenshot({ path: `${SHOTS}/2-editor-verify.png`, fullPage: true });

    await page.getByRole('button', { name: 'Remove test 3' }).click();
    await page.getByRole('button', { name: 'Run my solution against the tests' }).click();
    await expect(results.getByText('2 of 2 tests pass, ready to publish')).toBeVisible();
    await expect(page.getByText('Saved draft differs from the published copy')).toBeVisible();
    await page.getByRole('button', { name: 'Publish' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('the challenge is published either way');
    await dialog.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Published' })).toBeVisible();
    await expect(page.getByText('Saved draft differs from the published copy')).toHaveCount(0);
  });

  test('[ADMUI-LAB-003] problems are explained before saving: an empty question, and tests without a sample', async ({ page }) => {
    labsApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/add-two');
    await page.getByRole('region', { name: 'Question' }).getByLabel(/^Question/).fill('');
    await expect(alertBox(page).getByText('The question (statement) is required')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save draft' })).toBeDisabled();
    await page.getByRole('region', { name: 'Question' }).getByLabel(/^Question/).fill('Print the sum.');
    await page.getByRole('group', { name: 'Test 1' }).getByLabel('Shown to learners').selectOption('hidden');
    await expect(alertBox(page).getByText('At least one test must be a sample')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run my solution against the tests' })).toBeDisabled();
  });

  test('[ADMUI-LAB-004] on a phone (390 px) the editor fits the screen and the buttons stay reachable', async ({ page }) => {
    labsApi(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/add-two');
    await expect(page.getByRole('heading', { level: 1, name: 'Add two numbers' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(page.getByRole('button', { name: 'Run my solution against the tests' })).toBeInViewport();
    await page.screenshot({ path: `${SHOTS}/3-editor-phone.png` });
  });
});
