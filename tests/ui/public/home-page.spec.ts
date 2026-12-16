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

  test('[HOME-UI-007] the page opens on the intro, which stays pinned and builds up while scrolling, then gives way to the hero', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const heading = page.getByRole('heading', { name: "You don't need to be good to start. You get good by starting." });
    await expect(heading).toBeInViewport();
    const lastWord = heading.locator('span').last();
    const opacity = () => lastWord.evaluate((n) => Number(getComputedStyle(n).opacity));
    expect(await opacity()).toBeLessThan(0.3);
    const range = await page.locator('#intro').evaluate((n) => n.getBoundingClientRect().height - window.innerHeight);
    await page.mouse.wheel(0, range * 0.75);
    await expect.poll(opacity).toBeGreaterThan(0.95);
    await expect(heading).toBeInViewport();
    await page.locator('#hero').evaluate((n) => n.scrollIntoView());
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
    await expect(heading).not.toBeInViewport();
  });

  test('[HOME-UI-008] with "reduce motion" the intro is not pinned and is fully shown', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const heading = page.getByRole('heading', { name: "You don't need to be good to start. You get good by starting." });
    await expect.poll(() => heading.locator('span').evaluateAll((els) => Math.min(...els.map((e) => Number(getComputedStyle(e).opacity))))).toBe(1);
    expect(await page.locator('#intro').evaluate((n) => getComputedStyle(n.firstElementChild as Element).position)).toBe('static');
  });

  test('[HOME-UI-009] typing sound is off until the visitor turns it on, then plays while the headline is scrolled', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { keystrokes: number };
      w.keystrokes = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) { w.keystrokes++; return start.apply(this, args); };
    });
    const played = () => page.evaluate(() => (window as unknown as { keystrokes: number }).keystrokes);
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const range = await page.locator('#intro').evaluate((n) => n.getBoundingClientRect().height - window.innerHeight);
    const scrollThrough = async () => {
      for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, range * 0.08); await page.waitForTimeout(150); }
    };
    const sound = page.getByRole('button', { name: 'Typing sound' });
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    await scrollThrough();
    expect(await played()).toBe(0);

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(800);
    await sound.click();
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    const before = await played();
    await scrollThrough();
    expect(await played()).toBeGreaterThan(before + 2);

    await sound.click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(800);
    const muted = await played();
    await scrollThrough();
    expect(await played()).toBe(muted);
  });

  test('[HOME-UI-006] with "reduce motion" turned on, the page content is still shown', async ({ page }) => {
    // Regression: the section entrance used to render a different element for these visitors, which left every section invisible.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    // Playwright counts opacity 0 as visible, so read the opacity of the section wrapper around each heading.
    const h1 = page.getByRole('heading', { level: 1 });
    await h1.scrollIntoViewIfNeeded(); // below the intro, and sections appear as they enter the screen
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
