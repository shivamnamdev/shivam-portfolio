import { test, expect, type Page, type Route } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// Open Labs slice L3 (SCP-142): the learner Labs pages, driven by tapping and typing. The real pages, the real editor, the real browser Run
// (Pyodide in a Web Worker) and the real sign-in are used; the learner labs API (/api/labs/**) is answered by an in-test store, because the
// QA database needs SQL steps 11a and 11b first. The real API is covered by tests/api/labs-learner.spec.ts. Screenshots go to .tmp/labs-l3/.
// Every lab is open to guests; a solution opens after the learner's own submission: 2 free per track, then 30 points
// (docs/architecture/labs-open-and-solution-points.md). The store below follows those rules.
const SHOTS = '.tmp/labs-l3';
const ok = (data: unknown, extra: Record<string, unknown> = {}, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...extra }) });
const failWith = (status: number, error: string, extra: Record<string, unknown> = {}) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error, ...extra }) });

const ADD = {
  slug: 'add-two', trackSlug: 'python-basics', kind: 'python', title: 'Add two numbers', difficulty: 'easy', tags: ['math'], points: 10,
  statementMd: 'Read two whole numbers, one per line, and print their sum.\n\n```python\na = int(input())\n```', starter: { code: '# write your code here\n' },
  tests: [{ id: 't1', name: 'Sample 1', visibility: 'sample' }, { id: 't2', name: 'Big numbers', visibility: 'hidden' }],
  samples: [{ id: 't1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: '2\n3', expected: '5', compare: 'trim' }],
  hintCount: 2, hasSolution: true, history: [],
};
const TRACKS = [{ slug: 'python-basics', title: 'Python basics', kind: 'python', description: 'Start here', challenges: [
  { slug: 'add-two', title: 'Add two numbers', difficulty: 'easy', points: 10, tags: ['math'] },
  { slug: 'reverse', title: 'Reverse a word', difficulty: 'medium', points: 20, tags: [] },
] }];

type Sent = { method: string; path: string; body: any };
const ANSWER = { code: 'a = int(input())\nb = int(input())\nprint(a + b)\n' };
function labsApi(page: Page, opts: { signedIn: boolean; freeUsed?: number; balance?: number }) {
  const sent: Sent[] = [];
  let history: any[] = [];
  let unlocked = false;
  let freeUsed = opts.freeUsed ?? 0;
  let balance = opts.balance ?? 0;
  const access = () => !opts.signedIn ? { state: 'signed-out' } : unlocked ? { state: 'unlocked' } : !history.length ? { state: 'submit-first' }
    : freeUsed < 2 ? { state: 'free', freeLeft: 2 - freeUsed } : { state: balance >= 30 ? 'buy' : 'short', price: 30, balance };
  page.route('**/api/labs/**', async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const body = req.postData() ? JSON.parse(req.postData() as string) : undefined;
    sent.push({ method: req.method(), path, body });
    if (path === '/api/labs/tracks') return route.fulfill(ok(TRACKS, { signedIn: opts.signedIn }));
    if (path === '/api/labs/challenges/add-two') return route.fulfill(ok({ ...ADD, history, solutionAccess: access() }, { signedIn: opts.signedIn }));
    if (path === '/api/labs/challenges/reverse') return route.fulfill(ok({ ...ADD, slug: 'reverse', title: 'Reverse a word', history: [], solutionAccess: opts.signedIn ? { state: 'submit-first' } : { state: 'signed-out' } }, { signedIn: opts.signedIn }));
    if (path === '/api/labs/challenges/add-two/submit') {
      const right = /print\(\s*a\s*\+\s*b\s*\)/.test(body.code);
      if (opts.signedIn) history = [{ passed: right ? 2 : 1, total: 2, score: right ? 10 : 5, hintsUsed: 0, at: '2026-12-07T10:00:00.000Z' }, ...history];
      return route.fulfill(ok({
        results: [{ id: 't1', name: 'Sample 1', visibility: 'sample', pass: true, expected: '5', actual: '5\n' }, { id: 't2', name: 'Big numbers', visibility: 'hidden', pass: right }],
        passed: right ? 2 : 1, total: 2, score: right ? 10 : 5, allPassed: right, saved: opts.signedIn, claimed: !!body.claim && opts.signedIn,
        ...(opts.signedIn ? { solutionAccess: access() } : {}),
      }));
    }
    if (path.startsWith('/api/labs/hint/add-two/')) { const n = Number(path.split('/').pop()); return route.fulfill(ok({ n, text: n === 1 ? 'Use int() on each line' : 'Then add them', of: 2 })); }
    if (path === '/api/labs/solution/add-two') return unlocked ? route.fulfill(ok(ANSWER)) : route.fulfill(failWith(opts.signedIn ? 403 : 401, 'Not opened', { access: access() }));
    if (path === '/api/labs/solution/add-two/unlock' && req.method() === 'POST') {
      const a = access();
      if (a.state !== 'free' && a.state !== 'buy') return route.fulfill(failWith(403, 'Refused', { access: a }));
      const cost = a.state === 'buy' ? 30 : 0;
      if (cost) balance -= cost; else freeUsed += 1;
      unlocked = true;
      return route.fulfill(ok({ cost, already: false, solution: ANSWER }));
    }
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

  test('[LAB-UI-001] a guest sees the Labs list with every question open (no lock, no "Free to try"); Sign in opens the dialog', async ({ page }) => {
    labsApi(page, { signedIn: false });
    await page.goto('/labs');
    await expect(page.getByRole('heading', { name: 'Labs', level: 1 })).toBeVisible();
    const trackBox = page.getByRole('region', { name: 'Python basics' });
    await expect(trackBox.getByRole('link', { name: /Add two numbers/ })).toHaveAttribute('href', '/labs/python-basics/add-two');
    await expect(trackBox.getByRole('link', { name: /Reverse a word/ })).toHaveAttribute('href', '/labs/python-basics/reverse');
    await expect(page.getByText('Free to try')).toHaveCount(0);
    await expect(trackBox.getByRole('button')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/1-labs-list-guest.png`, fullPage: true });
    await page.getByRole('complementary', { name: 'Your progress' }).getByRole('button', { name: 'Sign in' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sign in to save your progress' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Sign in' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Not now' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/labs$/);
  });

  test('[LAB-UI-002] a guest runs code in the browser, submits, is offered sign-in on Next, and "Not now" moves on; the answer is kept in the tab', async ({ page }) => {
    test.setTimeout(150_000);
    const sent = labsApi(page, { signedIn: false });
    await page.goto('/labs/python-basics/add-two');
    await expect(page.getByRole('heading', { name: 'Add two numbers', level: 1 })).toBeVisible();
    await expect(page.getByText('a = int(input())').first()).toBeVisible();          // code block of the statement, shown as text
    await expect(page.getByText('Submit also runs 1 hidden test.')).toBeVisible();

    await typeCode(page, 'print(5)');
    await page.getByRole('button', { name: 'Test samples', exact: true }).click();         // real Pyodide in a Web Worker
    const runBox = page.getByRole('region', { name: 'Test samples' });
    await expect(runBox.getByText('1 of 1 tests pass')).toBeVisible({ timeout: 120_000 });

    await typeCode(page, 'a = int(input())\nb = int(input())\nprint(a - b)');
    await page.getByRole('button', { name: 'Test samples', exact: true }).click();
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
    await expect(page).toHaveURL(/\/labs\/python-basics\/reverse$/);                 // every lab is open: "Not now" moves on
    await expect(page.getByRole('heading', { name: 'Reverse a word', level: 1 })).toBeVisible();
    const kept = await page.evaluate(() => JSON.parse(sessionStorage.getItem('labs:guest-submission') || 'null'));
    expect(kept).toMatchObject({ slug: 'add-two', trackSlug: 'python-basics', result: { passed: 2, total: 2 } });
    expect(kept.code).toContain('print(a + b)');
  });

  test('[LAB-UI-003] a guest opens any question by its address; its Solution tab asks to sign in first', async ({ page }) => {
    labsApi(page, { signedIn: false });
    await page.goto('/labs/python-basics/reverse');
    await expect(page.getByRole('heading', { name: 'Reverse a word', level: 1 })).toBeVisible();
    await expect(page.locator('.monaco-editor')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Sign in to open this question.')).toHaveCount(0);
    await page.getByRole('tablist', { name: 'Question panel' }).getByRole('tab', { name: 'Solution' }).click();
    const gate = page.getByTestId('solution-gate');
    await expect(gate).toHaveAttribute('data-state', 'signed-out');
    await expect(gate).toContainText('Sign in, then submit your own answer, to open the solution.');
    await gate.getByRole('button', { name: 'Sign in' }).click();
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

  test('[LAB-UI-008] a reload of the challenge does not refill an emptied editor with the starter code (SCP-147)', async ({ page }) => {
    requireSignIn();
    test.setTimeout(120_000);
    await signInAs(page, EMAIL.edu);
    labsApi(page, { signedIn: true });
    // The reload that follows a saved submit is held until the editor has been emptied.
    let submitted = false;
    let release: () => void = () => {};
    const held = new Promise<void>((done) => { release = done; });
    await page.route('**/api/labs/challenges/add-two', async (route) => { if (submitted) await held; await route.fallback(); });
    await page.goto('/labs/python-basics/add-two');
    // SCP-165: this test needs the SAVED path (a signed-in submit refetches the challenge). On the nightly run the page once came up signed out,
    // Submit was graded as a guest, no refetch followed and the wait below hung for the whole 120 s. Check the account button first; if the
    // session did not reach the page, reload once, and otherwise fail here, fast, with the real cause.
    const account = page.locator('.cl-userButtonTrigger').first();
    if (!(await account.isVisible({ timeout: 15_000 }).catch(() => false))) await page.reload();
    await expect(account, 'the learner is signed in on the challenge page (SCP-165)').toBeVisible({ timeout: 20_000 });
    await typeCode(page, SOLUTION);
    submitted = true;
    const reload = page.waitForRequest((r) => r.method() === 'GET' && r.url().endsWith('/api/labs/challenges/add-two'));
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await reload;
    await page.evaluate(() => (window as any).monaco.editor.getEditors()[0].setValue(''));
    const answered = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().endsWith('/api/labs/challenges/add-two'));
    release();
    await answered;
    await page.waitForTimeout(1000);   // time for the page to apply the answer
    await expect(page.locator('.monaco-editor .view-lines')).toHaveText('');
  });

  test('[LAB-UI-005] after sign-in the kept guest answer is claimed once; hints come one at a time; the first solution of the track opens free', async ({ page }) => {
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
    const gate = page.getByTestId('solution-gate');
    await expect(gate).toContainText('Free: 2 of 2 free solutions left in this track.');
    await page.screenshot({ path: `${SHOTS}/6-solution-free.png` });
    await gate.getByRole('button', { name: 'Open the solution (free)' }).click();
    await expect(page.getByRole('region', { name: 'Problem' }).getByText('print(a + b)')).toBeVisible();
    expect(sent.filter((s) => s.method === 'POST' && s.path === '/api/labs/solution/add-two/unlock')).toHaveLength(1);

    await page.goto('/labs');
    await expect(page.getByRole('link', { name: /Reverse a word/ })).toBeVisible();      // signed in: no lock
    expect(sent.filter((s) => s.body?.claim === true)).toHaveLength(1);                // never sent twice
  });

  test('[LAB-UI-006] after the 2 free solutions: the price and the balance; buying shows the solution and the points spent; too few points shows no button', async ({ page }) => {
    requireSignIn();
    test.setTimeout(120_000);
    await signInAs(page, EMAIL.edu);
    const sent = labsApi(page, { signedIn: true, freeUsed: 2, balance: 140 });
    await page.goto('/labs/python-basics/add-two');
    await expect(page.getByRole('heading', { name: 'Add two numbers', level: 1 })).toBeVisible();
    const side = page.getByRole('tablist', { name: 'Question panel' });
    await side.getByRole('tab', { name: 'Solution' }).click();
    const gate = page.getByTestId('solution-gate');
    await expect(gate).toContainText('Submit your own answer first, then the solution opens.');
    await expect(gate.getByRole('button')).toHaveCount(0);

    await typeCode(page, SOLUTION);
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await expect(page.getByTestId('lab-submit-result').getByText('All tests pass!')).toBeVisible();
    await side.getByRole('tab', { name: 'Solution' }).click();
    await expect(gate).toContainText('This solution costs 30 points. You have 140.');
    await page.screenshot({ path: `${SHOTS}/7-solution-buy.png` });
    await gate.getByRole('button', { name: 'Open the solution for 30 points' }).click();
    await expect(page.getByRole('region', { name: 'Problem' }).getByText('print(a + b)')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: '30 points spent.' })).toBeVisible();
    expect(sent.filter((s) => s.path.endsWith('/unlock'))).toHaveLength(1);
  });

  test('[LAB-UI-007] not enough points: the Solution tab says what is needed and how to earn it, with no button', async ({ page }) => {
    requireSignIn();
    await signInAs(page, EMAIL.edu);
    const sent = labsApi(page, { signedIn: true, freeUsed: 2, balance: 10 });
    await page.goto('/labs/python-basics/add-two');
    await typeCode(page, 'print(5)');
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await expect(page.getByTestId('lab-submit-result').getByText('Not yet')).toBeVisible();
    await page.getByRole('tablist', { name: 'Question panel' }).getByRole('tab', { name: 'Solution' }).click();
    const gate = page.getByTestId('solution-gate');
    await expect(gate).toHaveAttribute('data-state', 'short');
    await expect(gate).toContainText('You need 30 points, you have 10. Earn points by solving labs or watching course videos.');
    await expect(gate.getByRole('button')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/8-solution-short.png` });
    expect(sent.filter((s) => s.path.endsWith('/unlock'))).toHaveLength(0);
  });
});
