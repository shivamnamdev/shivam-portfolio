import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// Open Labs slice L3 (SCP-142): the learner Labs pages, driven by tapping and typing. The real pages, the real editor, the real browser Run
// (Pyodide in a Web Worker) and the real sign-in are used; the learner labs API (/api/labs/**) is answered by an in-test store, because the
// QA database needs SQL steps 11a and 11b first. The real API is covered by tests/api/labs-learner.spec.ts. Screenshots go to .tmp/labs-l3/.
const SHOTS = '.tmp/labs-l3';
const ok = (data: unknown, extra: Record<string, unknown> = {}, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...extra }) });
const failWith = (status: number, error: string, extra: Record<string, unknown> = {}) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error, ...extra }) });

const ADD = {
  slug: 'add-two', trackSlug: 'python-basics', kind: 'python', title: 'Add two numbers', difficulty: 'easy', tags: ['math'], points: 10, open: true,
  statementMd: 'Read two whole numbers, one per line, and print their sum.\n\n```python\na = int(input())\n```', starter: { code: '# write your code here\n' },
  tests: [{ id: 't1', name: 'Sample 1', visibility: 'sample' }, { id: 't2', name: 'Big numbers', visibility: 'hidden' }],
  samples: [{ id: 't1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: '2\n3', expected: '5', compare: 'trim' }],
  hintCount: 2, hasSolution: true, history: [],
};
const TRACKS = [{ slug: 'python-basics', title: 'Python basics', kind: 'python', description: 'Start here', challenges: [
  { slug: 'add-two', title: 'Add two numbers', difficulty: 'easy', points: 10, tags: ['math'], open: true },
  { slug: 'reverse', title: 'Reverse a word', difficulty: 'medium', points: 20, tags: [], open: false },
] }];

type Sent = { method: string; path: string; body: any };
function labsApi(page: Page, opts: { signedIn: boolean }) {
  const sent: Sent[] = [];
  let history: any[] = [];
  page.route('**/api/labs/**', async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const body = req.postData() ? JSON.parse(req.postData() as string) : undefined;
    sent.push({ method: req.method(), path, body });
    if (path === '/api/labs/tracks') return route.fulfill(ok(TRACKS, { signedIn: opts.signedIn }));
    if (path === '/api/labs/challenges/add-two') return route.fulfill(ok({ ...ADD, history }, { signedIn: opts.signedIn }));
    if (path === '/api/labs/challenges/reverse') return opts.signedIn
      ? route.fulfill(ok({ ...ADD, slug: 'reverse', title: 'Reverse a word', open: false, history: [] }))
      : route.fulfill(failWith(401, 'Sign in to open this challenge', { locked: true, title: 'Reverse a word' }));
    if (path === '/api/labs/challenges/add-two/submit') {
      const right = /print\(\s*a\s*\+\s*b\s*\)/.test(body.code);
      if (opts.signedIn) history = [{ passed: right ? 2 : 1, total: 2, score: right ? 10 : 5, hintsUsed: 0, at: '2026-12-07T10:00:00.000Z' }, ...history];
      return route.fulfill(ok({
        results: [{ id: 't1', name: 'Sample 1', visibility: 'sample', pass: true, expected: '5', actual: '5\n' }, { id: 't2', name: 'Big numbers', visibility: 'hidden', pass: right }],
        passed: right ? 2 : 1, total: 2, score: right ? 10 : 5, allPassed: right, saved: opts.signedIn, canViewSolution: opts.signedIn, claimed: !!body.claim && opts.signedIn,
      }));
    }
    if (path.startsWith('/api/labs/hint/add-two/')) { const n = Number(path.split('/').pop()); return route.fulfill(ok({ n, text: n === 1 ? 'Use int() on each line' : 'Then add them', of: 2 })); }
    if (path === '/api/labs/solution/add-two') return opts.signedIn && history.length ? route.fulfill(ok({ code: 'a = int(input())\nb = int(input())\nprint(a + b)\n' })) : route.fulfill(failWith(403, 'Submit your own answer first'));
    return route.fulfill(failWith(404, 'not found'));
  });
  return sent;
}

async function typeCode(page: Page, code: string) {
  const editor = page.locator('.monaco-editor').first();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  // Clearing uses Monaco's own call (Cmd+A does not reach Monaco in headless Chromium on macOS; same as learning-python-writes.spec.ts);
  // the code itself is then typed key by key.
  await page.evaluate(() => (window as any).monaco.editor.getEditors()[0].setValue(''));
  await expect(page.locator('.monaco-editor .view-lines')).toHaveText('');
  await page.locator('.monaco-editor .view-lines').first().click();
  for (const line of code.split('\n')) { await page.keyboard.type(line); await page.keyboard.press('Enter'); await page.keyboard.press('Home'); }
}
const SOLUTION = 'a = int(input())\nb = int(input())\nprint(a + b)';

test.describe('Open Labs learner pages (L3) @regression', () => {
  test.describe.configure({ mode: 'serial' });

  test('[LAB-UI-001] a guest sees the Labs list, the free question and a lock that opens the sign-in dialog', async ({ page }) => {
    labsApi(page, { signedIn: false });
    await page.goto('/labs');
    await expect(page.getByRole('heading', { name: 'Labs', level: 1 })).toBeVisible();
    const trackBox = page.getByRole('region', { name: 'Python basics' });
    await expect(trackBox.getByRole('link', { name: /Add two numbers.*Free to try/ })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/1-labs-list-guest.png`, fullPage: true });
    await trackBox.getByRole('button', { name: /Reverse a word/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Sign in to save your progress' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Sign in' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Not now' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/labs$/);
  });

  test('[LAB-UI-002] a guest runs code in the browser, submits, and is asked to sign in on Next; the answer is kept in the tab', async ({ page }) => {
    test.setTimeout(150_000);
    const sent = labsApi(page, { signedIn: false });
    await page.goto('/labs/python-basics/add-two');
    await expect(page.getByRole('heading', { name: 'Add two numbers', level: 1 })).toBeVisible();
    await expect(page.getByText('a = int(input())').first()).toBeVisible();          // code block of the statement, shown as text
    await expect(page.getByText('Submit also runs 1 hidden test.')).toBeVisible();

    await typeCode(page, 'print(5)');
    await page.getByRole('button', { name: 'Run', exact: true }).click();         // real Pyodide in a Web Worker
    const runBox = page.getByRole('region', { name: 'Run (sample tests)' });
    await expect(runBox.getByText('1 of 1 tests pass')).toBeVisible({ timeout: 120_000 });

    await typeCode(page, 'a = int(input())\nb = int(input())\nprint(a - b)');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(runBox.getByText('0 of 1 tests pass')).toBeVisible({ timeout: 30_000 });
    await expect(runBox.getByText('Your output')).toBeVisible();
    await expect(runBox.getByText('-1', { exact: true })).toBeVisible();            // what the program printed, so the learner sees why

    await typeCode(page, SOLUTION);
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    const result = page.getByTestId('lab-submit-result');
    await expect(result.getByText('All tests pass! · 10 of 10 points')).toBeVisible();
    await expect(result.getByText('hidden test')).toBeVisible();
    await expect(result.getByText('You are not signed in, so this result is not saved.')).toBeVisible();
    const submitCall = sent.find((s) => s.method === 'POST' && s.path.endsWith('/submit'))!;
    expect(submitCall.body.code).toContain('print(a + b)');
    expect(submitCall.body.claim).toBeUndefined();
    await page.screenshot({ path: `${SHOTS}/2-challenge-guest-submitted.png`, fullPage: true });

    await result.getByRole('button', { name: 'Next question' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sign in to save your progress' });
    await expect(dialog.getByText('2 of 2')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/3-signin-dialog.png` });
    await dialog.getByRole('button', { name: 'Not now' }).click();
    await expect(page).toHaveURL(/\/labs\/python-basics\/add-two$/);                // the lock stays: "Not now" never skips it
    const kept = await page.evaluate(() => JSON.parse(sessionStorage.getItem('labs:guest-submission') || 'null'));
    expect(kept).toMatchObject({ slug: 'add-two', trackSlug: 'python-basics', result: { passed: 2, total: 2 } });
    expect(kept.code).toContain('print(a + b)');
  });

  test('[LAB-UI-003] a guest who opens a locked question by its address sees the lock, not the question', async ({ page }) => {
    labsApi(page, { signedIn: false });
    await page.goto('/labs/python-basics/reverse');
    await expect(page.getByRole('heading', { name: 'Reverse a word' })).toBeVisible();
    await expect(page.getByText('Sign in to open this question.')).toBeVisible();
    await expect(page.locator('.monaco-editor')).toHaveCount(0);
    await page.getByRole('button', { name: 'Sign in to continue' }).click();
    await expect(page.getByRole('dialog', { name: 'Sign in to save your progress' })).toBeVisible();
  });

  test('[LAB-UI-004] on a phone the challenge has Problem, Code and Console tabs', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    labsApi(page, { signedIn: false });
    await page.goto('/labs/python-basics/add-two');
    const problem = page.getByRole('region', { name: 'Problem' });
    await expect(problem).toBeVisible();
    await expect(page.getByRole('region', { name: 'Code' })).toBeHidden();
    await page.screenshot({ path: `${SHOTS}/4-phone-problem.png` });
    await page.getByRole('tab', { name: 'Code' }).tap().catch(() => page.getByRole('tab', { name: 'Code' }).click());
    await expect(page.getByRole('region', { name: 'Code' })).toBeVisible();
    await expect(problem).toBeHidden();
    await typeCode(page, SOLUTION);
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Console' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('lab-submit-result').getByText('All tests pass!')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/5-phone-results.png` });
  });

  test('[LAB-UI-005] after sign-in the kept guest answer is claimed once; hints come one at a time; the solution opens after a submission', async ({ page }) => {
    requireSignIn();
    test.setTimeout(120_000);
    await signInAs(page, EMAIL.edu);
    const sent = labsApi(page, { signedIn: true });
    await page.goto('/labs');
    await page.evaluate(() => sessionStorage.setItem('labs:guest-submission', JSON.stringify({ slug: 'add-two', trackSlug: 'python-basics', code: 'a = int(input())\nb = int(input())\nprint(a + b)', result: { passed: 2, total: 2, score: 10 }, at: Date.now() })));
    await page.goto('/labs/python-basics/add-two');
    await expect(page.getByRole('status')).toContainText('Your answer was saved: 2 of 2 tests pass.');
    const claims = sent.filter((s) => s.method === 'POST' && s.body?.claim === true);
    expect(claims).toHaveLength(1);
    expect(await page.evaluate(() => sessionStorage.getItem('labs:guest-submission'))).toBeNull();

    const side = page.getByRole('tablist', { name: 'Question panel' });
    await side.getByRole('tab', { name: 'Submissions' }).click();
    await expect(page.getByTestId('lab-history')).toContainText('2 of 2 tests');
    await side.getByRole('tab', { name: 'Question' }).click();
    await page.getByRole('button', { name: 'Show hint 1 of 2' }).click();
    await expect(page.getByText('Use int() on each line')).toBeVisible();
    await expect(page.getByText('Then add them')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show hint 2 of 2' }).click();
    await expect(page.getByText('Then add them')).toBeVisible();
    await side.getByRole('tab', { name: 'Solution' }).click();
    await page.getByRole('button', { name: 'Show the solution' }).click();
    await expect(page.getByRole('region', { name: 'Problem' }).getByText('print(a + b)')).toBeVisible();

    await page.goto('/labs');
    await expect(page.getByRole('link', { name: /Reverse a word/ })).toBeVisible();      // signed in: no lock
    expect(sent.filter((s) => s.body?.claim === true)).toHaveLength(1);                // never sent twice
  });
});
