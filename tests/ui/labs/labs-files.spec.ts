import { test, expect, type Page } from '@playwright/test';

// Starting files and file checks for Python labs (docs/architecture/labs-multi-file.md, SCP-152). The real page, editor and Pyodide worker; only the labs API
// is answered here. Screenshots: .tmp/labs-files/.
const SHOTS = '.tmp/labs-files';
const challenge = {
  slug: 'count-lines', trackSlug: 'python-basics', kind: 'python', title: 'Count lines', difficulty: 'easy', tags: [], points: 10,
  statementMd: 'Print how many lines data.txt has, then write the count to count.txt.',
  starter: { code: '# read data.txt\n', files: { 'data.txt': 'apple\nbanana\ncherry\n' } },
  tests: [{ id: 't1', name: 'Prints 3', visibility: 'sample' }, { id: 't2', name: 'Writes count.txt', visibility: 'sample' }],
  samples: [
    { id: 't1', name: 'Prints 3', visibility: 'sample', kind: 'stdout', expected: '3', compare: 'trim' },
    { id: 't2', name: 'Writes count.txt', visibility: 'sample', kind: 'file', path: 'count.txt', expected: '3', compare: 'trim', files: { 'data.txt': 'x\ny\nz\n' } },
  ],
  hintCount: 0, hasSolution: true, history: [], solutionAccess: { state: 'signed-out' },
};
const SOLUTION = 'n = len(open("data.txt").read().split())\nprint(n)\nopen("count.txt", "w").write(str(n))\nopen("data.txt", "w").write("overwritten")';

async function open(page: Page, phone = false) {
  await page.route('**/api/labs/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: path === '/api/labs/tracks' ? [] : challenge, signedIn: false }) });
  });
  await page.goto('/labs/python-basics/count-lines');
  if (phone) { await page.getByRole('tab', { name: 'Code' }).tap(); }
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 60_000 });
}
const setCode = (page: Page, code: string) => page.evaluate((c) => (window as any).monaco.editor.getEditors()[0].setValue(c), code);
const output = (page: Page) => page.getByRole('region', { name: 'Output' });

test.describe('Lab starting files and file checks @regression', () => {
  test('[LABFILES-UI-001] the starting file is listed beside main.py, shown read only in place of the editor, and main.py comes back with its code', async ({ page }) => {
    test.setTimeout(150_000);
    await open(page);
    const strip = page.getByRole('tablist', { name: 'Files' });
    await expect(strip.getByRole('tab')).toHaveText(['main.py', 'data.txt']);
    await expect(strip.getByRole('tab', { name: 'main.py' })).toHaveAttribute('aria-selected', 'true');
    await setCode(page, 'print("my code")');
    await strip.getByRole('tab', { name: 'data.txt' }).click();
    await expect(page.locator('pre[aria-label="File data.txt"]')).toHaveText('apple\nbanana\ncherry\n');
    await expect(page.getByText('Read only. Your program finds data.txt in its working folder')).toBeVisible();
    await expect(page.locator('.monaco-editor').first()).toBeHidden();
    await page.screenshot({ path: `${SHOTS}/1-file-shown.png` });
    await strip.getByRole('tab', { name: 'main.py' }).click();
    await expect(page.locator('.monaco-editor').first()).toBeVisible();
    expect(await page.evaluate(() => (window as any).monaco.editor.getEditors()[0].getValue())).toBe('print("my code")');
  });

  test('[LABFILES-UI-002] Run reads the starting file, and a second Run starts again from the original even after the program overwrote it', async ({ page }) => {
    test.setTimeout(150_000);
    await open(page);
    await setCode(page, 'print(open("data.txt").read().split()[0])\nopen("data.txt", "w").write("overwritten")');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(output(page).locator('pre')).toHaveText('apple\n', { timeout: 120_000 });
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(output(page).locator('pre')).toHaveText('apple\n', { timeout: 60_000 });
    await page.screenshot({ path: `${SHOTS}/2-run-reads-file.png` });
  });

  test('[LABFILES-UI-003] Test samples grades the file check on the test\'s own files and shows what the file held', async ({ page }) => {
    test.setTimeout(150_000);
    await open(page);
    await setCode(page, SOLUTION);
    await page.getByRole('button', { name: 'Test samples', exact: true }).click();
    const region = page.getByRole('region', { name: 'Test samples' });
    await expect(region.getByText('2 of 2 tests pass')).toBeVisible({ timeout: 120_000 });   // the file test brings 3 lines of its own, the other test uses the lab's file
    await setCode(page, SOLUTION.replace('str(n)', 'str(n + 1)'));
    await page.getByRole('button', { name: 'Test samples', exact: true }).click();
    await expect(region.getByText('1 of 2 tests pass')).toBeVisible({ timeout: 60_000 });
    await expect(region).toContainText('4');                                   // what the file held: 4 instead of 3
    await page.screenshot({ path: `${SHOTS}/3-test-samples.png` });
  });

  test('[LABFILES-UI-004] on a phone the Files strip fits inside the Code tab and a file opens with a tap', async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await open(page, true);
    const tab = page.getByRole('tab', { name: 'data.txt' });
    await expect(tab).toBeInViewport();
    await tab.tap();
    await expect(page.locator('pre[aria-label="File data.txt"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/4-phone.png` });
    await ctx.close();
  });
});
