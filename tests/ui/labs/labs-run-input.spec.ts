import { test, expect, type Page } from '@playwright/test';

// Python lab "Run" (docs/architecture/labs-run-with-input.md, SCP-150): the learner's program runs on its own and every input() asks in a pop-up,
// as in the course lab. The real page, the real editor and the real Pyodide worker; only the labs API is answered here. Screenshots: .tmp/labs-run/.
const SHOTS = '.tmp/labs-run';
const challenge = {
  slug: 'about-me', trackSlug: 'python-basics', kind: 'python', title: 'About me', difficulty: 'easy', tags: [], points: 10,
  statementMd: 'Read a name and print a greeting.', starter: { code: '# write your code here\n' },
  tests: [{ id: 't1', name: 'Sample 1', visibility: 'sample' }],
  samples: [{ id: 't1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: 'Ann', expected: 'Hello Ann', compare: 'trim' }],
  hintCount: 0, hasSolution: true, history: [], solutionAccess: { state: 'signed-out' },
};

async function open(page: Page, phone = false) {
  await page.route('**/api/labs/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: path === '/api/labs/tracks' ? [] : challenge, signedIn: false }) });
  });
  await page.goto('/labs/python-basics/about-me');
  if (phone) return;                                                  // the editor is on the Code tab, opened by the test
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 60_000 });
}
// Typed key by key (a program with no indentation, so the editor's auto-indent does not change it).
async function typeCode(page: Page, code: string) {
  await page.evaluate(() => (window as any).monaco.editor.getEditors()[0].setValue(''));
  await expect(page.locator('.monaco-editor .view-lines')).toHaveText('');
  await page.locator('.monaco-editor .view-lines').first().click();
  for (const line of code.split('\n')) { await page.keyboard.type(line); await page.keyboard.press('Enter'); await page.keyboard.press('Home'); }
}
// Answers each pop-up from `answers` (null cancels) and records the prompt text it showed.
function answerDialogs(page: Page, answers: (string | null)[]) {
  const shown: string[] = [];
  page.on('dialog', async (d) => {
    shown.push(d.message());
    const a = answers[shown.length - 1];
    if (a === null || a === undefined) await d.dismiss(); else await d.accept(a);
  });
  return shown;
}
const output = (page: Page) => page.getByRole('region', { name: 'Output' });

test.describe('Lab Run with input @regression', () => {
  test('[LABRUN-UI-001] Run asks for each input() in a pop-up with its prompt text and shows the whole conversation as output', async ({ page }) => {
    test.setTimeout(150_000);
    await open(page);
    const shown = answerDialogs(page, ['Ann', '30']);
    await typeCode(page, 'name = input("Your name: ")\nage = int(input("Age: "))\nprint("Hello", name, "you are", age)');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(output(page).locator('pre')).toHaveText('Your name: Ann\nAge: 30\nHello Ann you are 30\n', { timeout: 120_000 });
    expect(shown).toEqual(['Your name: ', 'Age: ']);
    await expect(page.getByRole('region', { name: 'Test samples' })).toHaveCount(0);        // Run does not grade the samples
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();
    await page.screenshot({ path: `${SHOTS}/1-run-with-input.png` });
  });

  test('[LABRUN-UI-002] cancelling a pop-up stops the program where it waited and says so', async ({ page }) => {
    test.setTimeout(150_000);
    await open(page);
    const shown = answerDialogs(page, ['Ann', null]);
    await typeCode(page, 'name = input("Your name: ")\nage = input("Age: ")\nprint("never printed")');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(output(page).getByText('Stopped: no input was given.')).toBeVisible({ timeout: 120_000 });
    await expect(output(page).locator('pre').first()).toHaveText('Your name: Ann\nAge: ');
    expect(shown).toEqual(['Your name: ', 'Age: ']);
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled();
  });

  test('[LABRUN-UI-003] an error in the program shows its message; input() inside try and except still asks, and a bare except does not hide it', async ({ page }) => {
    test.setTimeout(150_000);
    await open(page);
    const shown = answerDialogs(page, ['abc', 'Bo']);
    await typeCode(page, 'n = int(input("Number: "))');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(output(page).getByRole('alert')).toContainText('ValueError', { timeout: 120_000 });
    await expect(output(page).getByRole('alert')).toContainText('line 1');
    await expect(output(page).locator('pre').first()).toHaveText('Number: abc\n');
    // indented code is put in with Monaco's own call: the point here is the worker, not typing
    await page.evaluate(() => (window as any).monaco.editor.getEditors()[0].setValue('try:\n    name = input("N: ")\nexcept:\n    name = "swallowed"\nprint(name)\n'));
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(output(page).locator('pre').first()).toHaveText('N: Bo\nBo\n', { timeout: 60_000 });
    expect(shown).toEqual(['Number: ', 'N: ']);
  });

  test('[LABRUN-UI-004] a program without input() runs without a pop-up; Test samples still grades the samples on their own input', async ({ page }) => {
    test.setTimeout(150_000);
    await open(page);
    const shown = answerDialogs(page, []);
    await typeCode(page, 'print("no questions")');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(output(page).locator('pre')).toHaveText('no questions\n', { timeout: 120_000 });
    expect(shown).toEqual([]);
    await typeCode(page, 'name = input()\nprint("Hello", name)');
    await page.getByRole('button', { name: 'Test samples', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Test samples' }).getByText('1 of 1 tests pass')).toBeVisible({ timeout: 60_000 });
    expect(shown).toEqual([]);                                                                // the samples bring their own input
    await expect(page.getByRole('region', { name: 'Output' })).toHaveCount(0);
  });

  test('[LABRUN-UI-006] a file written before an input() is written once, and a second Run starts with no file left (SCP-151)', async ({ page }) => {
    test.setTimeout(150_000);
    await open(page);
    answerDialogs(page, ['Ann', 'Bo']);
    await typeCode(page, 'f = open("log.txt", "a")\nf.write("x\\n")\nf.close()\nname = input("Name: ")\nprint(repr(open("log.txt").read()))');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(output(page).locator('pre')).toHaveText("Name: Ann\n'x\\n'\n", { timeout: 120_000 });
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(output(page).locator('pre')).toHaveText("Name: Bo\n'x\\n'\n", { timeout: 60_000 });
  });

  test('[LABRUN-UI-005] on a phone Run, Test samples and Submit fit, and Run with a pop-up shows its output in the Console tab', async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await open(page, true);
    await expect(page.getByRole('tab', { name: 'Problem' })).toHaveAttribute('aria-selected', 'true');
    for (const name of ['Run', 'Test samples', 'Submit']) await expect(page.getByRole('button', { name, exact: true })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    answerDialogs(page, ['Ann']);
    await page.getByRole('tab', { name: 'Code' }).tap();
    await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 60_000 });
    await typeCode(page, 'print("Hello", input("Name: "))');
    await page.getByRole('button', { name: 'Run', exact: true }).tap();
    await expect(page.getByRole('tab', { name: 'Console' })).toHaveAttribute('aria-selected', 'true');
    await expect(output(page).locator('pre')).toHaveText('Name: Ann\nHello Ann\n', { timeout: 120_000 });
    await page.screenshot({ path: `${SHOTS}/5-phone-output.png` });
    await ctx.close();
  });
});
