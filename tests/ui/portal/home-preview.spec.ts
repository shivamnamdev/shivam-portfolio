import { test, expect } from '@playwright/test';
import { EMAIL } from '../../support/personas';
import { requireSignIn } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// The redesigned home page, admin only at /preview/home until the owner approves it (docs/blast/task_plan.md, 2026-12-03).
// The guard is app/preview/layout.tsx; the public `/` is unchanged.
const PATH = '/preview/home';
const NOTICE = 'Preview of the new home page';

test.describe('Home page preview @regression', () => {
  test('[HOMEPRV-UI-001] a visitor cannot open the preview and receives none of its text', async ({ request }) => {
    const res = await request.get(PATH, { maxRedirects: 0, headers: { 'User-Agent': 'shivam-academy-api-tests' } });
    expect(res.status()).not.toBe(200);
    expect(await res.text()).not.toContain(NOTICE);
  });

  test('[HOMEPRV-UI-002] a signed-in learner is sent to the learning area', async ({ page }) => {
    test.setTimeout(120_000);
    requireSignIn();
    await signInAs(page, EMAIL.mavish);
    await page.goto(PATH);
    await page.waitForURL(/\/learning/, { timeout: 30_000 });
    expect(await page.content()).not.toContain(NOTICE);
  });

  test('[HOMEPRV-UI-003] the admin sees the sections in the approved order and the main button leads to the cohorts', async ({ page }) => {
    test.setTimeout(120_000);
    requireSignIn();
    await signInAs(page, EMAIL.admin);
    await page.goto(PATH);
    await expect(page.getByTestId('home-preview-notice')).toContainText(NOTICE);
    await expect(page.getByRole('heading', { level: 1 })).toContainText("the way you'll use it at work");

    const order = ['Sound familiar?', 'How a cohort works', 'Open for enrollment', 'From past batches', 'Your instructor', 'Inside the platform', 'Before you enroll'];
    const tops: number[] = [];
    for (const text of order) {
      const el = page.getByText(text, { exact: true }).first();
      await expect(el).toBeVisible();
      tops.push((await el.boundingBox())!.y);
    }
    expect([...tops].sort((a, b) => a - b)).toEqual(tops);

    // Either open cohort cards or the "next batch soon" state: never an empty section.
    const cohorts = page.locator('#cohorts');
    await expect(cohorts.getByRole('link', { name: /View Details/i }).first().or(cohorts.getByTestId('home-no-open-cohort'))).toBeVisible();

    await page.getByRole('link', { name: 'See open cohorts' }).first().click();
    await expect(page).toHaveURL(/#cohorts$/);
    await expect(page.getByRole('heading', { name: 'Pick your cohort.' })).toBeInViewport();

    // Owner review only (HOME_PREVIEW_SHOTS=<dir>): screen-sized shots while scrolling, so the fade-in sections are captured as a visitor sees them.
    const dir = process.env.HOME_PREVIEW_SHOTS;
    if (dir) {
      for (const [name, size] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
        await page.setViewportSize(size);
        await page.goto(PATH);
        const height = await page.evaluate(() => document.body.scrollHeight);
        for (let y = 0, i = 0; y < height; y += size.height, i++) {
          await page.evaluate((top) => window.scrollTo(0, top), y);
          await page.waitForTimeout(700);
          await page.screenshot({ path: `${dir}/${name}-${String(i).padStart(2, '0')}.png` });
        }
      }
    }
  });
});
