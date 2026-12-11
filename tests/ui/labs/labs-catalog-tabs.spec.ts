import { test, expect, type Page } from '@playwright/test';

// /labs technology tabs and practice-list tables (docs/architecture/labs-catalog-tabs.md, SCP-142). The real page in a real browser,
// driven by clicks, taps and typing; only GET /api/labs/tracks is answered by the test, so every tab state can be shown. Screenshots: .tmp/labs-tabs/.
const SHOTS = '.tmp/labs-tabs';
const PY_BASICS = { slug: 'python-basics', title: 'Python basics', kind: 'python', description: 'Start here', challenges: [
  { slug: 'add-two', title: 'Add two numbers', difficulty: 'easy', points: 10, tags: ['math'] },
  { slug: 'reverse', title: 'Reverse a word', difficulty: 'medium', points: 20, tags: ['strings'] },
  { slug: 'primes', title: 'Count the primes', difficulty: 'hard', points: 30, tags: ['loops'] },
] };
const PY_MORE = { slug: 'python-more', title: 'Python practice', kind: 'python', description: 'Day by day worksheets', challenges: [
  { slug: 'loops-1', title: 'Print a square', difficulty: 'easy', points: 10, tags: ['loops'] },
] };
const LINUX = { slug: 'linux-basics', title: 'Linux basics', kind: 'linux', description: 'Files and folders', challenges: [
  { slug: 'list-files', title: 'List the files', difficulty: 'easy', points: 10, tags: [] },
] };
const PROGRESS: Record<string, object> = { 'add-two': { best: 10, solved: true, attempts: 1 }, reverse: { best: 5, solved: false, attempts: 2 } };

function tracksApi(page: Page, opts: { signedIn: boolean }) {
  const withProgress = (t: typeof PY_BASICS) => ({ ...t, challenges: t.challenges.map((c) => ({ ...c, ...(opts.signedIn ? PROGRESS[c.slug] : {}) })) });
  return page.route('**/api/labs/tracks', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ success: true, data: [withProgress(PY_BASICS), withProgress(PY_MORE), withProgress(LINUX)], signedIn: opts.signedIn }),
  }));
}
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Technologies' }).getByRole('tab', { name: new RegExp(`^${name}`) });

test.describe('Labs catalog tabs @regression', () => {
  test('[LABTAB-UI-001] a guest sees the technology tabs, greyed ones without labs, the Python tables and the progress ring; every row is open', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await tracksApi(page, { signedIn: false });
    await page.goto('/labs');
    await expect(tab(page, 'Python')).toHaveAttribute('aria-selected', 'true');
    await expect(tab(page, 'Python')).toContainText('4');
    await expect(tab(page, 'Linux')).toBeEnabled();
    for (const name of ['Git', 'Docker', 'Kubernetes', 'SQL']) {
      await expect(tab(page, name)).toBeDisabled();
      await expect(tab(page, name)).toContainText('Coming soon');
    }
    const panel = page.getByRole('tabpanel');
    await expect(panel.getByRole('heading', { name: 'Python.', level: 2 })).toBeVisible();
    const header = panel.getByRole('region', { name: 'Python labs' });
    await expect(header.getByText('Questions')).toBeVisible();
    await expect(header).toContainText('Questions4');
    await expect(header).toContainText('Points to earn70');
    await expect(header).not.toContainText('Free to try');
    await expect(header).not.toContainText('Sign in to open');
    const ring = page.getByTestId('labs-progress');
    await expect(ring).toContainText('Easy2');
    await expect(ring).toContainText('Hard1');
    await expect(ring).toContainText('4questions');
    await expect(panel.getByRole('region', { name: 'Linux basics' })).toHaveCount(0);    // other tab's track is not shown

    const basics = panel.getByRole('region', { name: 'Python basics' });
    await expect(basics.getByRole('link', { name: /Not started\. Add two numbers.*Easy/ })).toHaveAttribute('href', '/labs/python-basics/add-two');
    await expect(basics.getByRole('link', { name: /Reverse a word.*Medium/ })).toHaveAttribute('href', '/labs/python-basics/reverse');
    await expect(basics.getByRole('link', { name: /Count the primes.*Hard/ })).toHaveAttribute('href', '/labs/python-basics/primes');
    await expect(basics.getByRole('button')).toHaveCount(0);
    await expect(panel.getByLabel('Sign in to open')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/1-guest-desktop.png`, fullPage: true });
  });

  test('[LABTAB-UI-002] picking a tab shows its tracks and puts it in the address; arrow keys move between tabs with labs', async ({ page }) => {
    await tracksApi(page, { signedIn: false });
    await page.goto('/labs');
    await tab(page, 'Linux').click();
    await expect(page).toHaveURL(/\/labs\?tab=linux$/);
    await expect(tab(page, 'Linux')).toHaveAttribute('aria-selected', 'true');
    const panel = page.getByRole('tabpanel');
    await expect(panel.getByRole('region', { name: 'Linux basics' })).toBeVisible();
    await expect(panel.getByRole('region', { name: 'Python basics' })).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/2-linux-tab.png`, fullPage: true });
    await page.keyboard.press('ArrowRight');                                              // past the greyed tabs, back to Python
    await expect(tab(page, 'Python')).toHaveAttribute('aria-selected', 'true');
    await expect(tab(page, 'Python')).toBeFocused();
    await expect(page).toHaveURL(/\/labs\?tab=python$/);
    await page.reload();                                                                  // the address keeps the tab
    await expect(tab(page, 'Python')).toHaveAttribute('aria-selected', 'true');
  });

  test('[LABTAB-UI-003] ?tab= and the "Practice this course" #track open the right tab; a greyed tab in the address falls back', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await tracksApi(page, { signedIn: false });
    await page.goto('/labs?tab=linux');
    await expect(tab(page, 'Linux')).toHaveAttribute('aria-selected', 'true');
    await page.goto('/labs?tab=docker');
    await expect(tab(page, 'Python')).toHaveAttribute('aria-selected', 'true');
    await page.goto('/labs#python-more');
    await expect(tab(page, 'Python')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('section#python-more')).toBeInViewport();
    await page.goto('/labs#linux-basics');
    await expect(tab(page, 'Linux')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('section#linux-basics')).toBeInViewport();
  });

  test('[LABTAB-UI-004] the track pills jump to a track and the search filters by title or tag', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await tracksApi(page, { signedIn: false });
    await page.goto('/labs');
    await page.getByRole('navigation', { name: 'Tracks' }).getByRole('button', { name: /Python practice/ }).click();
    await expect(page.locator('section#python-more')).toBeInViewport();
    const search = page.getByRole('searchbox', { name: 'Search questions' });
    await search.fill('REVERSE');
    const panel = page.getByRole('tabpanel');
    await expect(panel.getByRole('link', { name: /Reverse a word/ })).toBeVisible();
    await expect(panel.getByRole('link', { name: /Add two numbers/ })).toHaveCount(0);
    await expect(panel.getByRole('region', { name: 'Python practice' })).toHaveCount(0);
    await search.fill('loops');                                                           // a tag, in both tracks
    await expect(panel.getByRole('link', { name: /Count the primes/ })).toBeVisible();
    await expect(panel.getByRole('link', { name: /Print a square/ })).toBeVisible();
    await search.fill('list the files');                                                  // only in the Linux tab
    await expect(panel.getByText('No question matches “list the files”.')).toBeVisible();
    await tab(page, 'Linux').click();                                                     // a new tab clears the search
    await expect(search).toHaveValue('');
  });

  test('[LABTAB-UI-005] a signed-in learner sees solved, tried and new rows, solved counts and no locks', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await tracksApi(page, { signedIn: true });
    await page.goto('/labs');
    const panel = page.getByRole('tabpanel');
    const basics = panel.getByRole('region', { name: 'Python basics' });
    await expect(basics.getByRole('link', { name: /^Solved\. Add two numbers/ })).toBeVisible();
    await expect(basics.getByRole('link', { name: /^Tried\. Reverse a word.*5 \/ 20/ })).toHaveAttribute('href', '/labs/python-basics/reverse');
    await expect(basics.getByRole('link', { name: /^Not started\. Count the primes/ })).toBeVisible();
    await expect(panel.getByLabel('Sign in to open')).toHaveCount(0);
    await expect(basics.getByTestId('track-progress')).toContainText('1 / 3 solved');
    await expect(panel.getByRole('region', { name: 'Python labs' })).toContainText('Solved1/4');
    await expect(panel.getByRole('region', { name: 'Python labs' })).toContainText('Points15/70');   // best scores 10 + 5 of 70
    await expect(page.getByTestId('labs-progress')).toContainText('Easy1/2');
    await expect(page.getByTestId('labs-progress')).toContainText('/4 solved');
    await page.screenshot({ path: `${SHOTS}/3-signed-in-desktop.png`, fullPage: true });
  });

  test('[LABTAB-UI-006] on a phone the tabs scroll sideways inside their row, the page does not, and a row opens by a tap', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await tracksApi(page, { signedIn: false });
    await page.goto('/labs');
    await expect(tab(page, 'Python')).toHaveAttribute('aria-selected', 'true');
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(sideways).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/4-guest-phone.png`, fullPage: true });
    await tab(page, 'Linux').tap();
    await expect(page).toHaveURL(/\?tab=linux$/);
    await page.getByRole('link', { name: /List the files/ }).tap();
    await expect(page).toHaveURL(/\/labs\/linux-basics\/list-files$/);
    await ctx.close();
  });

  test('[LABTAB-UI-007] a track has one table per level, Easy then Medium then Hard; the search hides an emptied level; solved counts per level', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1000 });
    await tracksApi(page, { signedIn: true });
    await page.goto('/labs');
    const basics = page.getByRole('tabpanel').getByRole('region', { name: 'Python basics' });
    const levels = basics.getByRole('group');
    await expect(levels).toHaveCount(3);
    await expect(levels.nth(0)).toHaveAccessibleName('Python basics: Easy');
    await expect(levels.nth(1)).toHaveAccessibleName('Python basics: Medium');
    await expect(levels.nth(2)).toHaveAccessibleName('Python basics: Hard');
    await expect(basics.getByTestId('level-easy')).toContainText('Easy · 1 question');
    await expect(basics.getByTestId('level-easy')).toContainText('1 / 1 solved');
    await expect(basics.getByTestId('level-medium')).toContainText('0 / 1 solved');
    await expect(basics.getByTestId('level-medium').getByRole('link', { name: /Reverse a word/ })).toBeVisible();
    await expect(basics.getByTestId('level-hard').getByRole('link', { name: /Count the primes/ })).toBeVisible();
    const more = page.getByRole('region', { name: 'Python practice' });
    await expect(more.getByRole('group')).toHaveCount(1);                                  // a one-level track has one table
    await page.screenshot({ path: `${SHOTS}/5-level-tables.png`, fullPage: true });
    await page.getByRole('searchbox', { name: 'Search questions' }).fill('reverse');
    await expect(basics.getByRole('group')).toHaveCount(1);
    await expect(basics.getByTestId('level-medium')).toBeVisible();
  });

  test('[LABDAY-UI-001] a track with days shows one table per day, and the search keeps only the matching day', async ({ page }) => {
    const q = (n: string, title: string, difficulty = 'easy') => ({ slug: `d-${n}`, title, difficulty, points: 2, tags: [] });
    const days = { slug: 'python-days', title: 'Python course', kind: 'python', description: 'Day by day', challenges: [
      q('1', 'Day 01.01: Print your name'), q('2', 'Day 01.02: Print your age'), q('3', 'Day 04.01: Positive number', 'medium'), q('4', 'Day 04.02: Eligible to vote'),
    ] };
    await page.route('**/api/labs/tracks', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [days], signedIn: false }) }));
    await page.goto('/labs');
    const track = page.getByRole('region', { name: 'Python course' });
    await expect(track.getByRole('group')).toHaveCount(2);
    const first = track.getByRole('group', { name: 'Python course: Day 01' });
    await expect(first).toContainText('Day 01 · 2 questions');
    await expect(first.getByRole('link')).toHaveCount(2);
    // The first day starts open; the others are closed until their header is clicked.
    const fourth = track.getByRole('group', { name: 'Python course: Day 04' });
    const fourthHead = fourth.getByRole('button', { name: /Day 04 · 2 questions/ });
    await expect(fourthHead).toHaveAttribute('aria-expanded', 'false');
    await expect(fourth.getByRole('link')).toHaveCount(0);
    await first.getByRole('button').click();
    await expect(first.getByRole('link')).toHaveCount(0);
    await fourthHead.click();
    await expect(fourth.getByRole('link', { name: /Positive number.*Medium/ })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/day-groups.png`, fullPage: true });
    await page.getByRole('searchbox').fill('vote');
    await expect(track.getByRole('group')).toHaveCount(1);
    await expect(track.getByRole('group', { name: 'Python course: Day 04' }).getByRole('link')).toHaveCount(1);
    // Clearing the search goes back to what the learner had opened and closed.
    await page.getByRole('searchbox').fill('');
    await expect(first.getByRole('link')).toHaveCount(0);
    await expect(fourth.getByRole('link')).toHaveCount(2);
  });

  test('[LABDAY-UI-002] on a phone the mapped course shows topics, and a signed-in learner starts on the first unsolved day', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const q = (n: string, title: string, solved = false) => ({ slug: `m-${n}`, title, difficulty: 'easy', points: 2, tags: [], solved });
    const course = { slug: 'python-beginners-python-practice', title: 'Python course', kind: 'python', description: 'Day by day', challenges: [
      q('1', 'Day 06.01: Count', true), q('2', 'Day 09.01: Count even numbers'), q('3', 'Day 25.01: Defaults'),
    ] };
    await page.route('**/api/labs/tracks', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [course], signedIn: true }) }));
    await page.goto('/labs');
    const track = page.getByRole('region', { name: 'Python course' });
    await expect(track.getByRole('button', { name: /While Loop · 1 question/ })).toHaveAttribute('aria-expanded', 'false');
    await expect(track.getByRole('button', { name: /For Loop · 1 question/ })).toHaveAttribute('aria-expanded', 'true');
    await expect(track.getByRole('button', { name: /OOPs: Constructor and Method Overriding/ })).toHaveAttribute('aria-expanded', 'false');
    await expect(track.getByRole('link')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/day-topics-phone.png`, fullPage: true });
  });
});
