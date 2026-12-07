import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSeed } from '../../support/guards';
import { signInAs } from '../../support/clerk';
import { sessionFor, type Session } from '../../support/api';
import { BASE, clearWriteLimits, cleanupAdminApi, cohort, course } from '../../support/adminApi';
import { mockExternals } from '../../support/learning';

// Open Labs slice L7 (SCP-142): "Practice this lesson". Real admin sign-in, real curriculum API and QA database for the lesson; the Labs challenge
// list is an in-test answer (labs need SQL 11a on QA). The learner side is checked twice: the real content route on QA (no live lab, so no link
// and no draft name leaks), and the page itself with a content answer that holds a resolved link. Screenshots: .tmp/labs-l7/.
const SHOTS = '.tmp/labs-l7';
const COURSE = 'qa-admui-prac-course';
const COHORT = 'qa-admui-prac-batch';
const LESSON = 'qapracui001';
const ok = (data: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
const challenge = (slug: string, title: string, trackSlug: string, status: string, published: boolean) =>
  ({ slug, title, trackSlug, status, kind: 'python', version: 1, draft: {}, published: published ? {} : null, publishedAt: null, hasUnpublishedChanges: false, updatedAt: '2026-12-07T09:00:00.000Z' });
function labsList(page: Page) {
  return page.route('**/api/admin/v1/labs/challenges*', (route: Route) => route.fulfill(ok({ items: [
    challenge('add-two', 'Add two numbers', 'python-basics', 'published', true),
    challenge('secret-draft-qa', 'Unfinished draft', 'python-basics', 'draft', false),
  ], nextCursor: null })));
}

test.describe('ADMUI Practice this lesson (L7) @regression', () => {
  test.describe.configure({ mode: 'serial' });
  let admin: Session;
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000); requireSeed(); await clearWriteLimits();
    admin = await sessionFor(browser, EMAIL.admin);
    await admin.request.post(`${BASE}/courses`, { data: course(COURSE) });
    await admin.request.post(`${BASE}/cohorts`, { data: cohort(COHORT, COURSE) });
    expect((await admin.request.put(`${BASE}/curriculum/${COHORT}`, { data: { modules: [{ title: 'Basics', lessons: [{ id: LESSON, title: 'Variables' }] }] } })).status()).toBe(201);
  });
  test.afterAll(async () => { await cleanupAdminApi(); await clearWriteLimits(); await admin?.close(); });
  test.beforeEach(async () => { test.setTimeout(150_000); });

  test('[ADMUI-LAB-PRAC-001] the owner picks a practice challenge for a lesson: a draft gets a warning, the saved lesson holds the slug, None removes it', async ({ page }) => {
    await labsList(page);
    await signInAs(page, EMAIL.admin);
    await page.goto(`/admin/curriculum/${COHORT}`);
    await page.getByRole('button', { name: 'Edit lesson Variables' }).click();
    const panel = page.getByRole('form', { name: 'Edit lesson Variables' });
    const picker = panel.getByLabel('Practice challenge (Open Labs, optional)');
    await expect(picker.locator('option')).toHaveText(['None', 'Add two numbers (python-basics, published)', 'Unfinished draft (python-basics, draft)']);

    await picker.selectOption('secret-draft-qa');
    await expect(panel.getByRole('note').filter({ hasText: 'This challenge is a draft' })).toBeVisible();
    await picker.selectOption('add-two');
    await expect(panel.getByRole('note').filter({ hasText: 'This challenge is a draft' })).toHaveCount(0);
    await panel.screenshot({ path: `${SHOTS}/1-admin-lesson-practice.png` });
    await panel.getByRole('button', { name: 'Save lesson' }).click();
    await expect(page.getByRole('form', { name: /Edit lesson/ })).toHaveCount(0, { timeout: 15000 });
    const saved = async () => (await (await admin.request.get(`${BASE}/curriculum/${COHORT}`)).json()).data.modules[0].lessons[0];
    expect(await saved()).toMatchObject({ id: LESSON, practice: 'add-two' });

    await page.getByRole('button', { name: 'Edit lesson Variables' }).click();
    await expect(picker).toHaveValue('add-two');                                   // the saved choice is shown again
    await picker.selectOption('');
    await panel.getByRole('button', { name: 'Save lesson' }).click();
    await expect(page.getByRole('form', { name: /Edit lesson/ })).toHaveCount(0, { timeout: 15000 });
    expect('practice' in (await saved())).toBe(false);
  });

  test('[ADMUI-LAB-PRAC-002] learners never see a link to a challenge that is not live: the real content route on QA drops it, draft name included', async ({ page }) => {
    const v = (await (await admin.request.get(`${BASE}/curriculum/${COHORT}`)).json()).data.version;
    expect((await admin.request.patch(`${BASE}/curriculum/${COHORT}/lessons/${LESSON}`, { headers: { 'If-Match': String(v) }, data: { practice: 'secret-draft-qa' } })).status()).toBe(200);
    await signInAs(page, EMAIL.admin);
    await mockExternals(page);
    const answer = page.waitForResponse((r) => r.url().includes(`/api/learning/content/${COHORT}`));
    await page.goto(`/learning/${COHORT}?preview=draft`);
    const body = await (await answer).text();
    expect(body).not.toContain('secret-draft-qa');
    expect(body).not.toContain('"practice"');
    await expect(page.getByText('Course Content')).toBeVisible({ timeout: 40000 });
    await expect(page.getByTestId('practice-lesson-link')).toHaveCount(0);
  });

  test('[LAB-PRAC-UI-001] a lesson with a live practice challenge shows "Practice this lesson" in its details, opening the challenge in a new tab', async ({ page }) => {
    await signInAs(page, EMAIL.admin);
    await mockExternals(page);
    await page.route(`**/api/learning/content/${COHORT}*`, (route: Route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      success: true, title: 'QA course', hasLiveLink: false,
      modules: [{ moduleTitle: 'Basics', videoIds: [LESSON], githubAssignments: {}, resources: {}, practice: { [LESSON]: { title: 'Add two numbers', href: '/labs/python-basics/add-two' } } }],
    }) }));
    await page.goto(`/learning/${COHORT}?preview=draft`);
    await expect(page.getByText('Course Content')).toBeVisible({ timeout: 40000 });
    const link = page.getByTestId('practice-lesson-link');
    await expect(link).toContainText('Practice this lesson');
    await expect(link).toContainText('Add two numbers');
    await expect(link).toHaveAttribute('href', '/labs/python-basics/add-two');
    await expect(link).toHaveAttribute('target', '_blank');
    await link.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/2-learning-practice-link.png` });
  });
});
