import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// SCP-144: a published challenge stays off /labs while its track is a draft, and the admin was not told. Real admin sign-in and pages; the labs
// admin API is an in-test store (a draft track and one draft challenge whose solution passes). Screenshots: .tmp/labs-scp144/.
const SHOTS = '.tmp/labs-scp144';
const ok = (data: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
const now = '2026-12-08T09:00:00.000Z';

function store(page: Page) {
  const track = { slug: 'py-practice', status: 'draft', version: 1, title: 'Python practice', kind: 'python', description: '', order: 0, updatedAt: now };
  const body = {
    title: 'Print hello', difficulty: 'easy', tags: [], points: 10, order: 0, open: false, statementMd: 'Print hello.', hints: [],
    starter: { code: '# your code\n' }, solution: { code: "print('hello')\n" },
    checks: [{ id: 't1', name: 'Prints hello', visibility: 'sample', kind: 'stdout', stdin: '1', expected: 'hello', compare: 'trim' }],
  };
  const ch: any = { slug: 'print-hello', status: 'draft', version: 1, trackSlug: track.slug, kind: 'python', title: body.title, draft: body, published: null, publishedAt: null, hasUnpublishedChanges: false, updatedAt: now };
  page.route('**/api/admin/v1/labs/**', async (route: Route) => {
    const req = route.request();
    const parts = new URL(req.url()).pathname.replace('/api/admin/v1/', '').split('/');   // labs, tracks|challenges, slug?, action?
    if (parts[1] === 'tracks') {
      if (parts.length === 2) return route.fulfill(ok({ items: [track], nextCursor: null }));
      if (parts[3] === 'publish') { track.status = 'published'; track.version += 1; }
      return route.fulfill(ok(track));
    }
    if (parts.length === 2) return route.fulfill(ok({ items: [ch], nextCursor: null }));
    if (parts[3] === 'publish') Object.assign(ch, { status: 'published', published: body, publishedAt: now, version: ch.version + 1 });
    return route.fulfill(ok(ch));
  });
}

test.describe('ADMUI labs track visibility (SCP-144) @regression', () => {
  test.beforeEach(async () => { test.setTimeout(150_000); requireSignIn(); });

  test('[ADMUI-LAB-VIS-001] the editor says a draft track hides the challenge, before and after Publish; the track panel counts what waits, and the note goes once the track is published', async ({ page }) => {
    store(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs/print-hello');
    const note = page.getByRole('note').filter({ hasText: 'py-practice' });
    await expect(note).toContainText('Publishing this challenge is not enough: its track "py-practice" is a draft');

    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Published' })).toBeVisible();
    await expect(note).toContainText('Learners cannot see this challenge on /labs yet: its track "py-practice" is a draft.');
    await page.screenshot({ path: `${SHOTS}/1-challenge-track-draft.png` });
    await note.getByRole('link', { name: 'Go to Labs' }).click();

    await expect(page).toHaveURL(/\/admin\/labs$/);
    await page.getByRole('button', { name: 'Python practice' }).click();
    const panel = page.getByRole('region', { name: 'Track py-practice' });
    const waits = panel.getByRole('note');
    await expect(waits).toHaveText('1 published challenge waits for this track: learners see none of them on /labs until you publish the track.');
    await panel.screenshot({ path: `${SHOTS}/2-track-panel-waits.png` });
    await panel.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
    await expect(waits).toHaveCount(0);

    await page.goto('/admin/labs/print-hello');
    await expect(page.getByRole('heading', { name: 'Print hello', level: 1 })).toBeVisible();
    await expect(page.getByRole('note').filter({ hasText: 'py-practice' })).toHaveCount(0);
  });
});
