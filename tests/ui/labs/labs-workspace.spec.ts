import { test, expect, type Page, type Route } from '@playwright/test';

// The challenge page as a full-screen workspace (docs/architecture/labs-challenge-layout.md, SCP-142): the lab bar and its ‹ › arrows, the
// Question, Solution and Submissions tabs, the divider (mouse and keys, remembered), the console that opens on Run, and the editor's Hint button.
// The real page, editor and browser Run; only /api/labs/** is answered by the test. Screenshots: .tmp/labs-workspace/.
const SHOTS = '.tmp/labs-workspace';
const ok = (data: unknown, extra: Record<string, unknown> = {}) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...extra }) });
const challenge = (slug: string, title: string, over: Record<string, unknown> = {}) => ({
  slug, trackSlug: 'python-basics', kind: 'python', title, difficulty: 'easy', tags: [], points: 10, open: true,
  statementMd: 'Read two whole numbers, one per line, and print their sum.\n\n```python\na = int(input())\n```',
  constraintsMd: 'Both numbers are between 0 and 1000.', starter: { code: '# write your code here\n' },
  tests: [{ id: 't1', name: 'Sample 1', visibility: 'sample' }, { id: 't2', name: 'Big numbers', visibility: 'hidden' }],
  samples: [{ id: 't1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: '2\n3', expected: '5', compare: 'trim' }],
  hintCount: 2, hasSolution: true, history: [], ...over,
});
const LIST = [
  { slug: 'add-two', title: 'Add two numbers', difficulty: 'easy', points: 10, tags: [], open: true },
  { slug: 'add-three', title: 'Add three numbers', difficulty: 'medium', points: 20, tags: [], open: false },
];
const TRACKS = [{ slug: 'python-basics', title: 'Python basics', kind: 'python', description: '', challenges: LIST }];

function api(page: Page, opts: { secondOpen?: boolean } = {}) {
  return page.route('**/api/labs/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/labs/tracks') return route.fulfill(ok(TRACKS, { signedIn: false }));
    if (path === '/api/labs/challenges/add-two') return route.fulfill(ok(challenge('add-two', 'Add two numbers'), { signedIn: false }));
    if (path === '/api/labs/challenges/add-three' && opts.secondOpen) return route.fulfill(ok(challenge('add-three', 'Add three numbers', { starter: { code: '# three numbers start here\n' } }), { signedIn: false }));
    if (path === '/api/labs/challenges/add-three') return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'Sign in to open this challenge', locked: true, title: 'Add three numbers' }) });
    if (path.startsWith('/api/labs/hint/add-two/')) { const n = Number(path.split('/').pop()); return route.fulfill(ok({ n, text: n === 1 ? 'Use int() on each line' : 'Then add them', of: 2 })); }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false,"error":"not found"}' });
  });
}
const width = (page: Page, name: string) => page.getByRole('region', { name }).evaluate((e) => e.getBoundingClientRect().width);

test.describe('Labs challenge workspace @regression', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('[LABWS-UI-001] the lab bar names the track and steps to the neighbouring questions; the left panel has Question, Solution and Submissions tabs', async ({ page }) => {
    await api(page);
    await page.goto('/labs/python-basics/add-two');
    await expect(page.getByRole('heading', { name: 'Add two numbers', level: 1 })).toBeVisible();
    const bar = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(bar.getByRole('link', { name: 'Python basics' })).toHaveAttribute('href', '/labs#python-basics');
    await expect(bar.getByRole('img', { name: 'Previous question (none)' })).toBeVisible();      // the first question
    await expect(bar.getByRole('link', { name: 'Next question in the track' })).toHaveAttribute('href', '/labs/python-basics/add-three');
    await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Console' })).toBeHidden();                    // closed until Run or Submit
    await page.screenshot({ path: `${SHOTS}/1-python-workspace.png` });

    const side = page.getByRole('tablist', { name: 'Question panel' });
    await expect(side.getByRole('tab', { name: 'Question' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Both numbers are between 0 and 1000.')).toBeVisible();
    await side.getByRole('tab', { name: 'Solution' }).click();
    await expect(page.getByText('Sign in and submit once to see the solution.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Add two numbers', level: 1 })).toBeHidden();
    await side.getByRole('tab', { name: 'Submissions' }).click();
    await expect(page.getByText('Sign in to keep your submissions.')).toBeVisible();

    await bar.getByRole('link', { name: 'Next question in the track' }).click();
    await expect(page).toHaveURL(/\/labs\/python-basics\/add-three$/);
    await expect(page.getByText('Sign in to open this question.')).toBeVisible();               // the next one is locked for a guest
  });

  test('[LABWS-UI-002] Run opens the console with the sample results; the Console button closes and opens it again', async ({ page }) => {
    test.setTimeout(150_000);
    await api(page);
    await page.goto('/labs/python-basics/add-two');
    await page.locator('.monaco-editor').first().waitFor({ timeout: 60_000 });
    await page.evaluate(() => (window as any).monaco.editor.getEditors()[0].setValue(''));
    await page.locator('.monaco-editor .view-lines').first().click();
    await page.keyboard.type('a = int(input())\nb = int(input())\nprint(a + b)');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    const consoleBox = page.getByRole('region', { name: 'Console' });
    await expect(consoleBox.getByRole('region', { name: 'Run (sample tests)' }).getByText('1 of 1 tests pass')).toBeVisible({ timeout: 120_000 });
    const toggle = page.getByRole('button', { name: 'Console' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await page.screenshot({ path: `${SHOTS}/2-console-open.png` });
    await toggle.click();
    await expect(consoleBox).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(consoleBox.getByText('1 of 1 tests pass')).toBeVisible();                       // the result is kept
  });

  test('[LABWS-UI-003] the divider resizes the panels by mouse and by keys, within the limits, and the width is remembered', async ({ page }) => {
    await api(page);
    await page.goto('/labs/python-basics/add-two');
    const divider = page.getByRole('separator', { name: 'Resize the question panel' });
    await expect(divider).toHaveAttribute('aria-valuenow', '40');
    const before = await width(page, 'Problem');

    const box = (await divider.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    const dragged = Number(await divider.getAttribute('aria-valuenow'));
    expect(dragged).toBeGreaterThan(50);
    expect(await width(page, 'Problem')).toBeGreaterThan(before + 200);

    const moved = (await divider.boundingBox())!;                                               // the divider has moved: start from where it is now
    await page.mouse.move(moved.x + moved.width / 2, moved.y + moved.height / 2);
    await page.mouse.down();
    await page.mouse.move(5, moved.y + moved.height / 2, { steps: 8 });                        // far past the left limit
    await page.mouse.up();
    await expect(divider).toHaveAttribute('aria-valuenow', '25');

    await divider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(divider).toHaveAttribute('aria-valuenow', '30');
    await page.keyboard.press('End');
    await expect(divider).toHaveAttribute('aria-valuenow', '65');
    await page.keyboard.press('ArrowLeft');
    await expect(divider).toHaveAttribute('aria-valuenow', '60');
    await page.reload();
    await expect(page.getByRole('separator', { name: 'Resize the question panel' })).toHaveAttribute('aria-valuenow', '60');
    await page.screenshot({ path: `${SHOTS}/3-divider-moved.png` });
  });

  test('[LABWS-UI-004] the editor\'s Hint button opens the next hint in the Question tab, then stops at the last one', async ({ page }) => {
    await api(page);
    await page.goto('/labs/python-basics/add-two');
    const side = page.getByRole('tablist', { name: 'Question panel' });
    await side.getByRole('tab', { name: 'Submissions' }).click();
    const hint = page.getByRole('region', { name: 'Code' }).getByRole('button', { name: 'Hint' });
    await hint.click();
    await expect(side.getByRole('tab', { name: 'Question' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Use int() on each line')).toBeVisible();
    await hint.click();
    await expect(page.getByText('Then add them')).toBeVisible();
    await expect(hint).toBeDisabled();
  });

  test('[LABWS-UI-005] on a phone: Problem, Code and Console tabs, no divider, Run and Submit always at the bottom; the page does not scroll sideways', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await api(page);
    await page.goto('/labs/python-basics/add-two');
    await expect(page.getByRole('tab', { name: 'Problem' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('separator', { name: 'Resize the question panel' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/4-phone-problem.png` });
    await page.getByRole('tab', { name: 'Code' }).tap();
    await expect(page.getByRole('region', { name: 'Code' })).toBeVisible();
    await expect(page.locator('.monaco-editor .view-lines').first()).toContainText('write your code here', { timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeInViewport();
    await page.screenshot({ path: `${SHOTS}/5-phone-code.png` });
    await ctx.close();
  });

  test('[LABWS-UI-006] moving with › opens the next question fresh: its own starter code, the Question tab, a closed console', async ({ page }) => {
    test.setTimeout(120_000);
    await api(page, { secondOpen: true });
    await page.goto('/labs/python-basics/add-two');
    await page.locator('.monaco-editor').first().waitFor({ timeout: 60_000 });
    await page.evaluate(() => (window as any).monaco.editor.getEditors()[0].setValue(''));
    await page.locator('.monaco-editor .view-lines').first().click();
    await page.keyboard.type("print('first question')");
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Console' })).toBeVisible();
    await page.getByRole('tablist', { name: 'Question panel' }).getByRole('tab', { name: 'Submissions' }).click();

    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Next question in the track' }).click();
    await expect(page.getByRole('heading', { name: 'Add three numbers', level: 1 })).toBeVisible();
    await expect(page.locator('.monaco-editor .view-lines').first()).toContainText('three numbers start here', { timeout: 60_000 });
    await expect(page.locator('.monaco-editor .view-lines').first()).not.toContainText('first question');
    await expect(page.getByRole('region', { name: 'Console' })).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Previous question' })).toHaveAttribute('href', '/labs/python-basics/add-two');
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('img', { name: 'Next question in the track (none)' })).toBeVisible();
    await page.goBack();                                                                       // the first question's own code is kept
    await expect(page.locator('.monaco-editor .view-lines').first()).toContainText('first question', { timeout: 60_000 });
  });
});
