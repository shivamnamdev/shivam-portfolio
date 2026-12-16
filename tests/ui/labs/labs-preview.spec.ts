import { test, expect, type Page } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSeed } from '../../support/guards';
import { signInAs } from '../../support/clerk';
import { adminDb } from '../../support/db';
import { splitDayTitle } from '../../../lib/labs/dayTitle';

// The admin's Labs learner preview (docs/architecture/labs-import-and-preview.md section 4), on the real QA database and pages: /preview/labs lists
// drafts with why learners do not see them, a draft challenge opens as learners would see it, Run works in the browser, and nothing is sent.
// Screenshots: .tmp/labs-preview/.
const SHOTS = '.tmp/labs-preview';
function watchWrites(page: Page) {
  const writes: string[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET' && new URL(r.url()).pathname.startsWith('/api/labs')) writes.push(`${r.method()} ${r.url()}`); });
  return writes;
}

test.describe('Labs learner preview @regression', () => {
  test.beforeEach(() => { test.setTimeout(180_000); requireSeed(); });

  test('[LABP-UI-001] from the admin Labs screen the owner opens the preview: drafts are listed with the reason, live tracks without one', async ({ page, context }) => {
    const draft = ((await adminDb().from('content_docs').select('key, doc').eq('kind', 'lab_challenge').eq('status', 'draft').limit(1)).data ?? [])[0];
    test.skip(!draft, 'no draft challenge on this database');
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs');
    const link = page.getByRole('link', { name: 'Preview Labs as a learner' });
    await expect(link).toHaveAttribute('href', '/preview/labs');
    await expect(link).toHaveAttribute('target', '_blank');
    const [tab] = await Promise.all([context.waitForEvent('page'), link.click()]);
    await expect(tab.getByTestId('preview-intro')).toBeVisible({ timeout: 30_000 });
    const row = tab.locator(`a[href="/preview/labs/${draft.doc.trackSlug}/${draft.key}"]`);       // titles repeat across tracks
    await expect(row).toContainText(draft.doc.draft.title);
    await expect(row).toContainText('A draft: learners do not see it until it is published.');
    const live = (await (await tab.request.get('/api/labs/tracks')).json()).data as { slug: string }[];
    for (const t of live) await expect(tab.locator(`section#${t.slug}`).getByRole('note')).toHaveCount(0);   // what is on /labs carries no warning
    await tab.screenshot({ path: `${SHOTS}/1-preview-list.png`, fullPage: true });
  });

  test('[LABP-UI-002] a draft Python challenge opens as learners would see it; Run works in the browser; Submit, hints and the solution are off; nothing is sent', async ({ page }) => {
    const draft = ((await adminDb().from('content_docs').select('key, doc').eq('kind', 'lab_challenge').eq('status', 'draft').limit(50)).data ?? []).find((r) => r.doc.kind === 'python');
    test.skip(!draft, 'no draft Python challenge on this database');
    const writes = watchWrites(page);
    await signInAs(page, EMAIL.admin);
    await page.goto(`/preview/labs/${draft!.doc.trackSlug}/${draft!.key}`);
    await expect(page.getByRole('heading', { name: splitDayTitle(draft!.doc.draft.title).title, level: 1 })).toBeVisible({ timeout: 30_000 });
    const banner = page.getByTestId('lab-preview-banner');
    await expect(banner).toContainText('Learner preview of the draft');
    await expect(banner).toContainText('A draft: learners do not see it until it is published.');
    await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: /^Show hint/ })).toHaveCount(0);
    await page.getByRole('tablist', { name: 'Question panel' }).getByRole('tab', { name: 'Solution' }).click();
    await expect(page.getByText('Learners see it after their first submission (off in the preview).')).toBeVisible();
    await page.getByRole('tablist', { name: 'Question panel' }).getByRole('tab', { name: 'Question' }).click();
    await expect(page.getByRole('link', { name: 'Labs preview' })).toHaveAttribute('href', '/preview/labs');

    await page.locator('.monaco-editor').first().waitFor({ timeout: 60_000 });
    await page.evaluate(() => (window as any).monaco.editor.getEditors()[0].setValue(''));
    await page.locator('.monaco-editor .view-lines').first().click();
    await page.keyboard.type("print('preview run')");
    await expect(page.locator('.monaco-editor .view-lines').first()).toContainText('preview run');
    await page.getByRole('button', { name: 'Test samples', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Test samples' }).getByText(/\d+ of \d+ tests pass/)).toBeVisible({ timeout: 120_000 });
    await page.keyboard.press('Control+Shift+Enter');                                     // the submit shortcut does nothing in the preview
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${SHOTS}/2-preview-challenge.png`, fullPage: true });
    expect(writes).toEqual([]);
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('labs:code:')))).toEqual([]);   // kept apart from learner code
  });

  test('[LABP-UI-003] a learner is sent away from the Labs preview, and a guest too', async ({ page, browser }) => {
    await signInAs(page, EMAIL.edu);
    await page.goto('/preview/labs');
    await expect(page).toHaveURL(/\/learning/);
    await expect(page.getByTestId('preview-intro')).toHaveCount(0);
    const guest = await browser.newPage();
    await guest.goto('/preview/labs/some-track/some-challenge');
    await expect(guest).not.toHaveURL(/\/preview\//);
    await guest.close();
  });

  test('[LABP-UI-004] the challenge editor opens the same challenge as a learner, in a new tab', async ({ page }) => {
    const any = ((await adminDb().from('content_docs').select('key, doc').eq('kind', 'lab_challenge').limit(1)).data ?? [])[0];
    test.skip(!any, 'no challenge on this database');
    await signInAs(page, EMAIL.admin);
    await page.goto(`/admin/labs/${any.key}`);
    const open = page.getByRole('link', { name: 'Open as learner' });
    await expect(open).toHaveAttribute('href', `/preview/labs/${any.doc.trackSlug}/${any.key}`);
    await expect(open).toHaveAttribute('target', '_blank');
  });
});
