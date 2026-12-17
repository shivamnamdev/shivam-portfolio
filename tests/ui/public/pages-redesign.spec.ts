import { test, expect } from '@playwright/test';
import { homePaths } from '../../../data/homePage';
import { contactCopy, pathSteps } from '../../../data/pagesCopy';

// About, Courses and Contact (SCP-162, wireframe approved 2026-12-16). Signed out; the mail request is intercepted, so nothing is sent.
test.describe('Public pages redesign @regression', () => {
  test('[PAGES-UI-001] /courses has three tabs and opens on Courses', async ({ page }) => {
    await page.goto('/courses');
    await expect(page.getByRole('tab')).toHaveText(['Courses', 'Learning paths', 'Live cohorts']);
    await expect(page.getByRole('tab', { name: 'Courses' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('link', { name: 'Try a free lab' })).toHaveAttribute('href', '/labs');
  });

  test('[PAGES-UI-002] every learning path shows its own steps and status', async ({ page }) => {
    await page.goto('/courses');
    await page.waitForLoadState('networkidle');
    await page.getByRole('tab', { name: 'Learning paths' }).click();
    const panel = page.locator('#catalog-panel');
    for (const p of homePaths) {
      await panel.getByRole('button', { name: p.title, exact: true }).click();
      await expect(panel.getByRole('heading', { name: p.title, exact: true })).toBeVisible();
      await expect(panel.getByText(p.status === 'available' ? 'Available' : 'Coming next', { exact: true })).toBeVisible();
      for (const step of pathSteps[p.id]) await expect(panel.getByText(step, { exact: true })).toBeVisible();
    }
  });

  test('[PAGES-UI-003] a tab can be linked to and survives a reload', async ({ page }) => {
    await page.goto('/courses#paths');
    await expect(page.getByRole('tab', { name: 'Learning paths' })).toHaveAttribute('aria-selected', 'true');
    await page.waitForLoadState('networkidle');
    await page.getByRole('tab', { name: 'Live cohorts' }).click();
    await expect(page).toHaveURL(/\/courses#live$/);
    await page.reload();
    await expect(page.getByRole('tab', { name: 'Live cohorts' })).toHaveAttribute('aria-selected', 'true');
  });

  test('[PAGES-UI-004] About tells the story and ends with a next step', async ({ page }) => {
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Meet Your Instructor');
    for (const chapter of ['The Dojo', 'The Symphony', 'The Code']) await expect(page.getByRole('heading', { name: new RegExp(chapter) })).toBeAttached();
    const browse = page.getByRole('link', { name: 'Browse courses' });
    await browse.scrollIntoViewIfNeeded();
    await expect(browse).toHaveAttribute('href', '/courses');
    await expect(page.getByRole('link', { name: 'Try a free lab' })).toHaveAttribute('href', '/labs');
  });

  test('[PAGES-UI-005] Contact offers WhatsApp beside the form', async ({ page }) => {
    await page.goto('/contact');
    await expect(page.getByRole('link', { name: 'Message me' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=/);
    await expect(page.getByRole('button', { name: 'Send Message' })).toBeVisible();
  });

  test('[PAGES-UI-006] the chosen topic becomes the subject of the message (request intercepted)', async ({ page }) => {
    let body: Record<string, unknown> | null = null;
    await page.route('**/api/send-email', (route) => { body = route.request().postDataJSON(); return route.fulfill({ json: { success: true } }); });
    await page.goto('/contact');
    await page.waitForLoadState('networkidle');
    await page.getByText('Payment or refund', { exact: true }).click();
    await page.getByLabel('Full Name').fill('QA Visitor');
    await page.getByLabel('Email Address').fill('qa@example.com');
    await page.getByLabel('Message').fill('A test question.');
    await page.getByRole('button', { name: 'Send Message' }).click();
    await expect(page.getByText('Message Sent!')).toBeVisible();
    expect(body).toMatchObject({ name: 'QA Visitor', email: 'qa@example.com', message: 'A test question.', subject: 'Contact page: Payment or refund' });
  });

  test('[PAGES-UI-007] the common questions on Contact open', async ({ page }) => {
    await page.goto('/contact');
    const f = contactCopy.faq[1];
    const q = page.getByText(f.q, { exact: true });
    await q.scrollIntoViewIfNeeded();
    await q.click();
    await expect(page.getByText(f.a, { exact: true })).toBeVisible();
  });

  for (const path of ['/about', '/courses', '/contact']) {
    test(`[PAGES-UI-008] ${path} fits a phone screen`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
    test(`[PAGES-UI-009] ${path} shows its content with "reduce motion" on`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      const h1 = page.getByRole('heading', { level: 1 });
      await expect.poll(() => h1.evaluate((n) => { let o = 1; for (let e: Element | null = n; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; })).toBeGreaterThan(0.99);
    });
  }
});
