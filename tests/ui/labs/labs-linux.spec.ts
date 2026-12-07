import { test, expect, type Page, type Route } from '@playwright/test';
import { gradeLinux } from '../../../lib/labs/gradeCommands';

// Open Labs slice L5 (SCP-142): the learner Linux workspace, driven by typing into the real terminal. The pages, the terminal, the simulator and the
// file panel are real; the learner labs API (/api/labs/**) is an in-test store until SQL 11a and 11b are on QA, but its Submit answer is graded
// with the real grader (lib/labs/gradeCommands.ts) on the command log the page sent. Screenshots: .tmp/labs-l5/.
const SHOTS = '.tmp/labs-l5';
const ok = (data: unknown, extra: Record<string, unknown> = {}) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...extra }) });
const START = {
  tree: { dir: { home: { dir: { learner: { dir: { logs: { dir: { 'app.log': { file: 'INFO start\nERROR disk full\nINFO retry\nERROR timeout\n' } } } } } } } } },
  cwd: '/home/learner',
};
const CHECKS = [
  { id: 't1', name: 'Archive folder', visibility: 'sample', kind: 'fs-state', rule: { type: 'is-dir', path: '/home/learner/archive' } },
  { id: 't2', name: 'Errors kept', visibility: 'hidden', kind: 'fs-state', rule: { type: 'file-equals', path: '/home/learner/archive/errors.txt', text: 'ERROR disk full\nERROR timeout\n' } },
  { id: 't3', name: 'Private', visibility: 'hidden', kind: 'fs-state', rule: { type: 'mode', path: '/home/learner/archive/errors.txt', mode: '600' } },
];
const CH = {
  slug: 'keep-errors', trackSlug: 'linux-basics', kind: 'linux', title: 'Keep the errors', difficulty: 'easy', tags: [], points: 30, open: true,
  statementMd: 'Make a folder archive, save the ERROR lines of logs/app.log in archive/errors.txt, and make that file readable only by you.', starter: START,
  tests: CHECKS.map(({ id, name, visibility }) => ({ id, name, visibility })), samples: [CHECKS[0]], hintCount: 0, hasSolution: true, history: [],
};
const TRACKS = [{ slug: 'linux-basics', title: 'Linux basics', kind: 'linux', description: '', challenges: [{ slug: 'keep-errors', title: 'Keep the errors', difficulty: 'easy', points: 30, tags: [], open: true }] }];

function api(page: Page) {
  const submits: any[] = [];
  page.route('**/api/labs/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/labs/tracks') return route.fulfill(ok(TRACKS, { signedIn: false }));
    if (path === '/api/labs/challenges/keep-errors') return route.fulfill(ok(CH, { signedIn: false }));
    if (path === '/api/labs/challenges/keep-errors/submit') {
      const body = JSON.parse(route.request().postData() as string);
      submits.push(body);
      const graded = gradeLinux(START as any, CHECKS as any, body.commands);
      const results = CHECKS.map((c, i) => ({ id: c.id, name: c.name, visibility: c.visibility, pass: graded[i].pass }));
      const passed = results.filter((r) => r.pass).length;
      return route.fulfill(ok({ results, passed, total: 3, score: passed * 10, allPassed: passed === 3, saved: false, canViewSolution: false }));
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false,"error":"not found"}' });
  });
  return submits;
}
async function type(page: Page, cmd: string) {
  const input = page.getByRole('textbox', { name: 'Command' });
  await input.click();
  await page.keyboard.type(cmd);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('log', { name: 'Terminal output' })).toContainText(cmd);
}
const log = (page: Page) => page.getByRole('log', { name: 'Terminal output' });

test.describe('Open Labs Linux workspace (L5) @regression', () => {
  test('[LAB-LINUX-UI-001] a guest types shell commands, sees the files change, runs the samples, submits the log graded by the real grader, and keeps it after a reload', async ({ page }) => {
    const submits = api(page);
    await page.goto('/labs/linux-basics/keep-errors');
    await expect(page.getByRole('heading', { name: 'Keep the errors', level: 1 })).toBeVisible();
    await expect(page.getByText('/home/learner/archive is a folder')).toBeVisible();          // the sample test in plain words
    const tree = page.getByTestId('file-tree');
    await expect(tree).toContainText('learner/ (you are here)');
    await expect(page.getByTestId('lab-terminal')).toContainText('learner@labs:~$');

    await type(page, 'ls');
    await expect(log(page)).toContainText('logs');
    await type(page, 'grep ERROR logs/app.log');
    await expect(log(page)).toContainText('ERROR disk full\nERROR timeout');
    await type(page, 'mkdir archive');
    await expect(tree).toContainText('archive/');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Run (sample tests)' }).getByText('1 of 1 tests pass')).toBeVisible();

    await type(page, 'grep ERROR logs/app.log > archive/errors.txt');
    await type(page, 'cd archive');
    await expect(page.getByTestId('lab-terminal')).toContainText('learner@labs:~/archive$');
    await type(page, 'ls -l');
    await expect(log(page)).toContainText('-rw-r--r-- 1 learner learner    30 errors.txt');
    await type(page, 'chmod 600 errors.txt');
    await type(page, 'rm -rf /');                                                             // refused with a clear message, nothing breaks
    await expect(log(page)).toContainText("dangerous to operate recursively on '/'");
    await type(page, 'vim errors.txt');
    await expect(log(page)).toContainText('Write files with echo "text" > file');
    await tree.getByRole('button', { name: 'errors.txt' }).click();
    await expect(tree).toContainText('/home/learner/archive/errors.txt · mode 600');
    await page.screenshot({ path: `${SHOTS}/1-linux-workspace.png`, fullPage: true });

    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await expect(page.getByTestId('lab-submit-result').getByText('All tests pass!')).toBeVisible();
    expect(submits).toHaveLength(1);
    expect(submits[0].code).toBeUndefined();
    expect(submits[0].commands).toEqual(['ls', 'grep ERROR logs/app.log', 'mkdir archive', 'grep ERROR logs/app.log > archive/errors.txt', 'cd archive', 'ls -l', 'chmod 600 errors.txt', 'rm -rf /', 'vim errors.txt']);

    await page.reload();
    await expect(log(page)).toContainText('chmod 600 errors.txt');                              // the log is kept in the browser and replayed
    await expect(page.getByTestId('lab-terminal')).toContainText('learner@labs:~/archive$');
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(log(page)).not.toContainText('mkdir');
    await expect(page.getByTestId('file-tree')).not.toContainText('archive/');
    await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeDisabled();
  });

  test('[LAB-LINUX-UI-002] a wrong answer: Submit reports the hidden tests that fail, without their rules', async ({ page }) => {
    api(page);
    await page.goto('/labs/linux-basics/keep-errors');
    await type(page, 'mkdir archive');
    await type(page, 'cp logs/app.log archive/errors.txt');
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    const result = page.getByTestId('lab-submit-result');
    await expect(result.getByText('Not yet · 10 of 30 points')).toBeVisible();
    await expect(page.getByText('/home/learner/archive/errors.txt has mode')).toHaveCount(0);   // hidden rules are never described
  });

  test('[LAB-LINUX-UI-003] on a phone the Terminal tab holds the terminal and the files; typing works there and nothing overflows', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    api(page);
    await page.goto('/labs/linux-basics/keep-errors');
    await page.getByRole('tab', { name: 'Terminal' }).tap().catch(() => page.getByRole('tab', { name: 'Terminal' }).click());
    await type(page, 'mkdir -p archive/2026/december/week-one');
    await expect(page.getByTestId('file-tree')).toContainText('week-one/');
    await type(page, 'cd archive/2026/december/week-one');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/2-linux-phone.png` });
  });
});
