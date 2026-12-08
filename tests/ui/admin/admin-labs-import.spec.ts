import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// Open Labs slice L6 (SCP-142): the "Labs from the courses' data files" import screen and the Labs card of the reports screen. Real admin sign-in
// and pages. The import answer is an in-test store (a real import writes drafts and runs Python; the API specs cover it once SQL 11a is on QA).
// The reports card is checked twice: with a stubbed answer that has rows, and against the real API. Screenshots: .tmp/labs-l6/.
const SHOTS = '.tmp/labs-l6';
const ok = (data: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });

const WORKSHEET = 'a worksheet of several questions: split it or edit the statement before publishing';
const py = (n: number, extra: string[] = []) => ({ slug: `python-basics-day-${n}`, title: `Day ${n}: Topic ${n}`, course: 'python-basics', kind: 'python', notes: extra });
const ITEMS = [
  ...Array.from({ length: 7 }, (_, i) => py(i + 1)),
  { slug: 'git-course-day-01', title: 'Day 01: First repository', course: 'git-course', kind: 'git', notes: ['not imported: 1 "file is staged" step (the end state is checked instead)'] },
];
// An in-test import API: a dry run lists everything; apply makes only the slugs sent (at most 5), like the server. Day 2 and Day 6 "need tests".
function importApi(page: Page, delayMs = 0) {
  const sent: any[] = [];
  const made = new Set<string>();
  page.route('**/api/admin/v1/labs/**', (route: Route) => route.fulfill(ok({ items: [], nextCursor: null })));
  page.route('**/api/admin/v1/import/labs', async (route: Route) => {
    const body = JSON.parse(route.request().postData() as string);
    sent.push(body);
    if (body.apply && delayMs) await new Promise((r) => setTimeout(r, delayMs));
    const now = new Set<string>();
    if (body.apply) for (const s of body.slugs ?? []) { made.add(s); now.add(s); }
    const results = [
      ...ITEMS.map((i) => {
        if (now.has(i.slug)) return { ...i, action: 'created', passes: !/day-(2|6)$/.test(i.slug), notes: i.kind === 'python' ? [WORKSHEET, ...i.notes] : i.notes };
        if (made.has(i.slug)) return { ...i, action: 'exists', notes: ['already in Open Labs; left as it is'] };
        return { ...i, action: 'create' };
      }),
      { slug: 'python-basics-day-9', title: 'Day 9', course: 'python-basics', kind: 'python', action: 'skipped', notes: ['the assignment is a Word file (copy its text into a challenge by hand)'] },
    ];
    return route.fulfill(ok({ dryRun: !body.apply, created: now.size, remaining: results.filter((r) => r.action === 'create').length, results }));
  });
  return sent;
}

test.describe('ADMUI labs import and report (L6) @regression', () => {
  test.beforeEach(async () => { test.setTimeout(120_000); requireSignIn(); });

  test('[ADMUI-LAB-IMPORT-001] the owner previews (nothing written), ticks two labs, imports only those, and reads each state in plain words', async ({ page }) => {
    const sent = importApi(page);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs');
    const panel = page.getByRole('region', { name: "Labs from the courses' data files" });
    await expect(panel).toBeVisible();
    const importBtn = panel.getByRole('button', { name: /^Import selected/ });
    await expect(importBtn).toBeDisabled();                                        // nothing picked before a preview

    await panel.getByRole('button', { name: 'Preview (changes nothing)' }).click();
    await expect(panel.getByRole('status')).toHaveText('Preview, nothing was written: 8 ready to import, 0 already in Labs, 1 not imported.');
    const result = panel.getByTestId('labs-import-result');
    await expect(result.getByRole('row', { name: /Day 1: Topic 1/ })).toContainText('Ready to import');
    await expect(result.getByRole('row', { name: /Day 9/ })).toContainText('Not imported');
    await expect(result.getByRole('row', { name: /Day 9/ })).toContainText('the assignment is a Word file');
    await expect(result.getByRole('row', { name: /Day 9/ }).getByRole('checkbox')).toHaveCount(0);   // only importable rows can be ticked
    expect(sent).toEqual([{ apply: false }]);

    await result.getByRole('checkbox', { name: /Import Day 1: Topic 1/ }).check();
    await result.getByRole('checkbox', { name: /Import Day 2: Topic 2/ }).check();
    await expect(importBtn).toHaveText('Import selected (2)');
    await importBtn.click();
    await expect(panel.getByRole('status')).toHaveText('2 imported: 1 ready to publish, 1 needs tests. 6 still ready to import.');
    expect(sent[1]).toEqual({ apply: true, slugs: ['python-basics-day-1', 'python-basics-day-2'] });
    const day1 = result.getByRole('row', { name: /Day 1: Topic 1/ });
    await expect(day1).toContainText('Imported, ready to publish');
    await expect(day1.getByRole('link', { name: 'Day 1: Topic 1' })).toHaveAttribute('href', '/admin/labs/python-basics-day-1');
    await expect(result.getByRole('row', { name: /Day 2: Topic 2/ })).toContainText('Imported, needs tests');
    await expect(result.getByRole('row', { name: /Day 3: Topic 3/ })).toContainText('Ready to import');   // not picked, not made
    await expect(day1).not.toContainText('a worksheet');                            // the worksheet note is said once, above the table
    await expect(result.getByRole('note')).toContainText('Every Python lab is a whole worksheet');
    await expect(result.getByRole('row', { name: /Day 01: First repository/ })).toContainText('"file is staged" step');
    await expect(importBtn).toHaveText('Import selected (0)');
    await expect(importBtn).toBeDisabled();

    await result.getByText('What the states mean').click();
    await expect(result.getByText('Publish refuses it until it has tests its solution passes')).toBeVisible();
    await panel.screenshot({ path: `${SHOTS}/2-admin-import.png` });
  });

  test('[ADMUI-LAB-IMPORT-002] a course filter and "Select all" pick 7 labs; they go in two calls of 5 and 2, and the summary adds both up', async ({ page }) => {
    const sent = importApi(page, 1500);
    await signInAs(page, EMAIL.admin);
    await page.goto('/admin/labs');
    const panel = page.getByRole('region', { name: "Labs from the courses' data files" });
    await panel.getByRole('button', { name: 'Preview (changes nothing)' }).click();
    const result = panel.getByTestId('labs-import-result');
    await expect(result.getByRole('row')).toHaveCount(10);                          // header and 9 labs
    await result.getByRole('combobox', { name: 'Show course' }).selectOption('python-basics');
    await expect(result.getByRole('row', { name: /Day 01: First repository/ })).toHaveCount(0);
    await result.getByRole('checkbox', { name: 'Select all ready to import (7)' }).check();
    await panel.getByRole('button', { name: 'Import selected (7)' }).click();
    const progress = panel.getByTestId('labs-import-progress');
    await expect(progress).toContainText('Importing 1 to 5 of 7');
    await expect(result.getByRole('checkbox', { name: /Import Day 7/ })).toBeDisabled();   // no changing the pick mid-import
    await expect(progress).toContainText('Importing 6 to 7 of 7');
    await panel.screenshot({ path: `${SHOTS}/5-admin-import-progress.png` });
    await expect(progress).toHaveCount(0, { timeout: 15000 });
    await expect(panel.getByRole('status')).toHaveText('7 imported: 5 ready to publish, 2 need tests. 1 still ready to import.');
    expect(sent.slice(1).map((b) => b.slugs.length)).toEqual([5, 2]);
    expect(sent.slice(1).flatMap((b) => b.slugs)).toEqual(Array.from({ length: 7 }, (_, i) => `python-basics-day-${i + 1}`));
    await expect(result.getByRole('row', { name: /Day 1: Topic 1/ })).toContainText('Imported, ready to publish');   // made by the first call, kept
    await result.getByRole('combobox', { name: 'Show course' }).selectOption('');
    await expect(result.getByRole('row', { name: /Day 01: First repository/ })).toContainText('Ready to import');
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
