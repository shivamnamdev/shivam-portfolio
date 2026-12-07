import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// Open Labs slice L6 (SCP-142): the "Labs from the courses' data files" import screen and the Labs card of the reports screen. Real admin sign-in
// and pages. The import answer is an in-test store (a real import writes drafts and runs Python; the API specs cover it once SQL 11a is on QA).
// The reports card is checked twice: with a stubbed answer that has rows, and against the real API. Screenshots: .tmp/labs-l6/.
const SHOTS = '.tmp/labs-l6';
const ok = (data: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });

const ITEMS = [
  { slug: 'python-basics-day-1-variables', title: 'Day 1: Variables', course: 'python-basics', kind: 'python', notes: ['a worksheet of several questions: split it or edit the statement before publishing'] },
  { slug: 'python-basics-day-2-strings', title: 'Day 2: Strings', course: 'python-basics', kind: 'python', notes: ['a worksheet of several questions: split it or edit the statement before publishing'] },
  { slug: 'git-course-day-01', title: 'Day 01: First repository', course: 'git-course', kind: 'git', notes: ['not imported: 1 "file is staged" step (the end state is checked instead)'] },
];
function importApi(page: Page) {
  const sent: any[] = [];
  const made = new Set<string>();
  page.route('**/api/admin/v1/labs/**', (route: Route) => route.fulfill(ok({ items: [], nextCursor: null })));
  page.route('**/api/admin/v1/import/labs', async (route: Route) => {
    const body = JSON.parse(route.request().postData() as string);
    sent.push(body);
    const results = [
      ...ITEMS.map((i) => {
        if (made.has(i.slug)) return { ...i, action: 'exists', notes: ['already in Open Labs; left as it is'] };
        if (!body.apply) return { ...i, action: 'create' };
        made.add(i.slug);
        return { ...i, action: 'created', passes: i.kind === 'git' ? true : i.slug.endsWith('variables') };
      }),
      { slug: 'python-basics-day-5', title: 'Day 5', course: 'python-basics', kind: 'python', action: 'skipped', notes: ['the assignment is a Word file (copy its text into a challenge by hand)'] },
    ];
    const created = results.filter((r) => r.action === 'created').length;
    return route.fulfill(ok({ dryRun: !body.apply, created, remaining: results.filter((r) => r.action === 'create').length, results }));
  });
  return sent;
}

test.describe('ADMUI labs import and report (L6) @regression', () => {
  test.beforeEach(async () => { test.setTimeout(120_000); requireSignIn(); });

  test('[ADMUI-LAB-IMPORT-001] the owner previews the import (nothing written), imports the drafts, and sees per assignment what happened', async ({ page }) => {
    const sent = importApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs');
    const panel = page.getByRole('region', { name: "Labs from the courses' data files" });
    await expect(panel).toBeVisible();
    const importBtn = panel.getByRole('button', { name: 'Import the next 5' });
    await expect(importBtn).toBeDisabled();                                        // nothing to import before a preview

    await panel.getByRole('button', { name: 'Preview (changes nothing)' }).click();
    await expect(panel.getByRole('status')).toHaveText('Preview, nothing was written: 3 to create, 0 already in Labs, 1 skipped.');
    const result = panel.getByTestId('labs-import-result');
    await expect(result.getByRole('row', { name: /Day 1: Variables/ })).toContainText('Will be created as a draft');
    await expect(result.getByRole('row', { name: /Day 5/ })).toContainText('the assignment is a Word file');
    expect(sent).toEqual([{ apply: false }]);

    await importBtn.click();
    await expect(panel.getByRole('status')).toHaveText('3 drafts created. Nothing is left to import.');
    await expect(result.getByRole('row', { name: /Day 1: Variables/ })).toContainText('Created as a draft, solution passes');
    await expect(result.getByRole('row', { name: /Day 2: Strings/ })).toContainText('solution does NOT pass yet');
    await expect(result.getByRole('row', { name: /Day 01: First repository/ })).toContainText('"file is staged" step');
    await expect(importBtn).toBeDisabled();                                        // nothing left
    expect(sent).toEqual([{ apply: false }, { apply: true }]);
    await panel.screenshot({ path: `${SHOTS}/2-admin-import.png` });

    await panel.getByRole('button', { name: 'Preview (changes nothing)' }).click();   // a second preview: everything is already in Labs
    await expect(panel.getByRole('status')).toHaveText('Preview, nothing was written: 0 to create, 3 already in Labs, 1 skipped.');
  });

  test('[ADMUI-REPORT-LABS-001] the reports screen shows the Labs card: counts per challenge, no learner names', async ({ page }) => {
    await page.route('**/api/admin/v1/reports/labs', (route: Route) => route.fulfill(ok({ total: 7, truncated: false, rows: [
      { challenge: 'add-two', title: 'Add two numbers', track: 'python-basics', status: 'published', attempts: 5, learners: 3, solved: 2, passRate: 67, avgHints: 0.4 },
      { challenge: 'merge-feature', title: 'Merge a feature', track: 'git-basics', status: 'published', attempts: 2, learners: 1, solved: 0, passRate: 0, avgHints: 1 },
    ] })));
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/reports');
    const card = page.getByRole('region', { name: 'Labs' });
    await expect(card.getByRole('row', { name: /Add two numbers/ })).toContainText('67%');
    await expect(card.getByRole('row', { name: /Merge a feature/ })).toContainText('git-basics');
    await card.screenshot({ path: `${SHOTS}/3-admin-labs-report.png` });
  });

  test('[ADMUI-REPORT-LABS-002] against the real API the Labs card loads (an empty report says why when the attempts table is missing)', async ({ page }) => {
    await signInAs(page, EMAIL.admin);
    const answer = page.waitForResponse((r) => r.url().includes('/api/admin/v1/reports/labs'));
    await page.goto('/admin/reports');
    const res = await answer;
    expect(res.status()).toBe(200);
    const data = (await res.json()).data;
    const card = page.getByRole('region', { name: 'Labs' });
    await expect(card).toBeVisible();
    if (data.note) await expect(card).toContainText(data.note);
    for (const r of data.rows) expect(Object.keys(r).sort()).toEqual(['attempts', 'avgHints', 'challenge', 'learners', 'passRate', 'solved', 'status', 'title', 'track']);
  });
});
