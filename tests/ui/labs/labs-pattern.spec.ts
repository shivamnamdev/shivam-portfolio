import { test, expect } from '@playwright/test';

// Pattern compare (docs/architecture/labs-flexible-tests-and-code-rules.md section 5): what a learner reads on a sample test whose output has
// placeholders. A guest, with the labs API answered here; the judging itself is covered by tests/unit/labs-output-pattern.spec.ts.
const challenge = {
  slug: 'about-me', trackSlug: 'python-basics', kind: 'python', title: 'About me', difficulty: 'easy', tags: [], points: 10,
  statementMd: 'Print your name and age, then a sentence about them.', starter: { code: '# write your code here\n' },
  tests: [{ id: 't1', name: 'Sample 1', visibility: 'sample' }],
  samples: [{ id: 't1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: '', expected: '{name} {age:int}\n{name} is {age:int} years old', compare: 'pattern' }],
  hintCount: 0, hasSolution: true, history: [], solutionAccess: { state: 'signed-out' },
};

test('[LABPAT-UI-001] a sample test with placeholders says that any value is accepted there', async ({ page }) => {
  await page.route('**/api/labs/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    const data = path === '/api/labs/tracks' ? [] : challenge;
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data, signedIn: false }) });
  });
  await page.goto('/labs/python-basics/about-me');
  await expect(page.getByText('{name} is {age:int} years old')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Parts in { } are your choice')).toBeVisible();
  await page.screenshot({ path: '.tmp/labs-pattern/1-learner.png' });
});

test('[LABCODE-UI-001] a code rule is shown before Submit, and Run says what the code is missing', async ({ page }) => {
  const withRule = { ...challenge, samples: [
    { id: 't1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: '', expected: '1', compare: 'trim' },
    { id: 't2', name: 'Loop', visibility: 'sample', kind: 'code', rule: { type: 'uses', construct: 'loop' } },
  ], tests: [{ id: 't1', name: 'Sample 1', visibility: 'sample' }, { id: 't2', name: 'Loop', visibility: 'sample' }], starter: { code: 'print(1)\n' } };
  await page.route('**/api/labs/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: path === '/api/labs/tracks' ? [] : withRule, signedIn: false }) });
  });
  await page.goto('/labs/python-basics/about-me');
  await expect(page.getByText('Use a loop')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Test samples' }).click();
  await expect(page.getByText('Your code does not use a loop')).toBeVisible({ timeout: 90_000 });
  await page.screenshot({ path: '.tmp/labs-pattern/2-code-rule.png' });
});
