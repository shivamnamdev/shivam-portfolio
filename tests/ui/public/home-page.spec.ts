import { test, expect } from '@playwright/test';
import { expectOnPath } from '../../support/assertions';
import { homePaths } from '../../../data/homePage';

// The home page (SCP-136, platform vision and recorded-first in SCP-138). Section order approved by the owner on 2026-12-04
// (wireframe draft 2, docs/blast/task_plan.md). Signed out, read-only. The copy lives in data/homePage.ts; PUB-LAND-001..009
// (landing-navigation.spec.ts) cover the PRD 02 cases.
const ORDER = ['The journey', 'Learning paths', 'How every course works', 'Courses', 'From past learners', 'Your instructor', 'Inside the platform', 'Before you enroll'];

test.describe('Home page @regression', () => {
  test('[HOME-UI-001] a visitor sees every section in the approved order', async ({ page }) => {
    await page.goto('/');
    await expectOnPath(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText("You're not bad at tech");
    const tops: number[] = [];
    for (const label of ORDER) {
      const el = page.locator('main').getByText(label, { exact: true }).first(); // main only: the menu also has a "Courses" link
      await el.scrollIntoViewIfNeeded();
      await expect(el, label).toBeVisible();
      tops.push((await el.evaluate((n) => n.getBoundingClientRect().top + window.scrollY)));
    }
    expect([...tops].sort((a, b) => a - b)).toEqual(tops);
  });

  test('[HOME-UI-002] every "Start learning" button leads to the courses section', async ({ page }) => {
    await page.goto('/');
    const buttons = page.getByRole('link', { name: 'Start learning' });
    expect(await buttons.count()).toBeGreaterThanOrEqual(4);
    for (const href of await buttons.evaluateAll((els) => els.map((e) => e.getAttribute('href')))) expect(href).toBe('#courses');
    await buttons.last().click();
    await expect(page.getByRole('heading', { name: 'Start where you are.' })).toBeInViewport();
  });

  test('[HOME-UI-003] the FAQ opens and closes from the keyboard', async ({ page }) => {
    await page.goto('/');
    const question = page.getByText('Can I start today?', { exact: true });
    const answer = page.getByText(/enroll and start straight away/);
    await question.scrollIntoViewIfNeeded();
    await expect(answer).toBeHidden();
    await question.focus();
    await page.keyboard.press('Enter');
    await expect(answer).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(answer).toBeHidden();
  });

  test('[HOME-UI-004] each learning path shows its status; available paths open the catalog, the others offer a WhatsApp message', async ({ page }) => {
    await page.goto('/');
    for (const p of homePaths) {
      const card = page.getByTestId(`home-path-${p.id}`);
      await card.scrollIntoViewIfNeeded();
      await expect(card.getByRole('heading', { name: p.title })).toBeVisible();
      if (p.status === 'available') {
        await expect(card.getByText('Available', { exact: true })).toBeVisible();
        await expect(card.getByRole('link', { name: `See ${p.title} courses` })).toHaveAttribute('href', '/courses');
      } else {
        await expect(card.getByText('Coming next', { exact: true })).toBeVisible();
        const notify = card.getByRole('link', { name: `Tell me when ${p.title} opens` });
        // Hidden only when no WhatsApp number is configured; when shown it opens a chat that names the path.
        if (await notify.count()) await expect(notify).toHaveAttribute('href', new RegExp(`^https://wa\\.me/\\d+\\?text=.*${encodeURIComponent(p.title)}`));
      }
    }
  });

  test('[HOME-UI-006] with "reduce motion" turned on, the page content is still shown', async ({ page }) => {
    // Regression: the section entrance used to render a different element for these visitors, which left every section invisible.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    // Playwright counts opacity 0 as visible, so read the opacity of the section wrapper around each heading.
    const h1 = page.getByRole('heading', { level: 1 });
    await expect(h1).toBeVisible();
    await expect.poll(() => h1.evaluate((n) => getComputedStyle(n.parentElement as Element).opacity)).toBe('1');
    const faq = page.getByRole('heading', { name: 'Questions, answered.' });
    await faq.scrollIntoViewIfNeeded();
    await expect(faq).toBeVisible();
    await expect.poll(() => faq.evaluate((n) => getComputedStyle(n.parentElement as Element).opacity)).toBe('1');
  });

  test('[HOME-UI-005] recorded courses come first and live cohorts are marked tentative when none is open', async ({ page }) => {
    await page.goto('/');
    const section = page.locator('#courses');
    await section.scrollIntoViewIfNeeded();
    const startToday = section.getByRole('heading', { name: 'Recorded courses + live doubt sessions' });
    const liveHeading = section.getByRole('heading', { name: 'Live cohorts' });
    await expect(startToday).toBeVisible();
    await expect(liveHeading).toBeVisible();
    const [a, b] = await Promise.all([startToday, liveHeading].map((l) => l.evaluate((n) => n.getBoundingClientRect().top)));
    expect(a).toBeLessThan(b);
    await expect(section.getByTestId('home-live-upcoming')).toContainText('tentative');
  });
});
