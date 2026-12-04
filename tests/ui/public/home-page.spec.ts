import { test, expect } from '@playwright/test';
import { expectOnPath } from '../../support/assertions';

// The home page (SCP-136): one goal, enrolling in a cohort. Section order approved by the owner on 2026-12-03 (docs/blast/task_plan.md).
// Signed out, read-only. The copy lives in data/homePage.ts; PUB-LAND-001..009 (landing-navigation.spec.ts) cover the PRD 02 cases.
const ORDER = ['Sound familiar?', 'How a cohort works', 'Open for enrollment', 'From past batches', 'Your instructor', 'Inside the platform', 'Before you enroll'];

test.describe('Home page @regression', () => {
  test('[HOME-UI-001] a visitor sees every section in the approved order', async ({ page }) => {
    await page.goto('/');
    await expectOnPath(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText("the way you'll use it");
    const tops: number[] = [];
    for (const label of ORDER) {
      const el = page.getByText(label, { exact: true }).first();
      await el.scrollIntoViewIfNeeded();
      await expect(el, label).toBeVisible();
      tops.push((await el.evaluate((n) => n.getBoundingClientRect().top + window.scrollY)));
    }
    expect([...tops].sort((a, b) => a - b)).toEqual(tops);
  });

  test('[HOME-UI-002] every "See open cohorts" button leads to the cohort section', async ({ page }) => {
    await page.goto('/');
    const buttons = page.getByRole('link', { name: 'See open cohorts' });
    expect(await buttons.count()).toBeGreaterThanOrEqual(4);
    for (const href of await buttons.evaluateAll((els) => els.map((e) => e.getAttribute('href')))) expect(href).toBe('#cohorts');
    await buttons.last().click();
    await expect(page.getByRole('heading', { name: 'Pick your cohort.' })).toBeInViewport();
  });

  test('[HOME-UI-003] the FAQ opens and closes from the keyboard', async ({ page }) => {
    await page.goto('/');
    const question = page.getByText('What if I miss a live class?', { exact: true });
    const answer = page.getByText(/Sessions are recorded and available on the learning portal/);
    await question.scrollIntoViewIfNeeded();
    await expect(answer).toBeHidden();
    await question.focus();
    await page.keyboard.press('Enter');
    await expect(answer).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(answer).toBeHidden();
  });
});
