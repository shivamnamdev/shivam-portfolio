import { test, expect } from '@playwright/test';
import { COURSE, EMAIL } from '../../support/personas';
import { requireSeed } from '../../support/guards';
import { signInAs } from '../../support/clerk';

// SCP-160: the plan cards (components/CoursePricing.tsx) must know the learner owns the course. The browser cannot read
// user_enrollments, so the answer has to come from /api/learning/enrollments. Read-only: mavish is seeded as enrolled in Course A.
test.describe('plan cards for an enrolled learner @regression', () => {
  test.beforeEach(() => { requireSeed(); test.setTimeout(90_000); });
  const enrolled = 'You are Enrolled — Go to Dashboard';

  test('[CHK-ENR-015] an enrolled learner sees "You are Enrolled" on every plan and no coupon box', async ({ page }) => {
    await signInAs(page, EMAIL.mavish);
    await page.goto(`/courses/${COURSE.A}`);
    await expect(page.getByRole('button', { name: enrolled })).toHaveCount(2, { timeout: 30000 });
    await expect(page.getByLabel('Have a Coupon Code?')).toHaveCount(0);
  });

  test('[CHK-ENR-016] the enrolled state follows the server answer: without the course in it, no plan says "You are Enrolled"', async ({ page }) => {
    // Same learner and page as above (a finished cohort is a 404 for people who do not own it); only the answer changes.
    await signInAs(page, EMAIL.mavish);
    await page.route('**/api/learning/enrollments', route => route.fulfill({ json: { success: true, slugs: [] } }));
    const answered = page.waitForResponse(r => r.url().includes('/api/learning/enrollments'), { timeout: 30000 });
    await page.goto(`/courses/${COURSE.A}`);
    await answered;
    await expect(page.getByRole('heading', { name: /Flexible Pricing/ })).toBeVisible();
    await expect(page.getByRole('button', { name: enrolled })).toHaveCount(0);
  });
});
