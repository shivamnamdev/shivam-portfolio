import { test, expect } from '@playwright/test';
import { allowSlowSignIn, SIGN_IN_TIMEOUT_MS } from '../support/api';

test.describe('sign-in timeout for test setup @unit', () => {
  test('[SIGNTO-UNIT-001] the default 30 s limit is raised to the sign-in limit', () => {
    expect(allowSlowSignIn(30_000)).toBe(SIGN_IN_TIMEOUT_MS);
  });
  test('[SIGNTO-UNIT-002] a longer limit is kept, never lowered', () => {
    expect(allowSlowSignIn(300_000)).toBe(300_000);
  });
  test('[SIGNTO-UNIT-003] the sign-in limit is at least 90 s, enough for two slow sign-ins', () => {
    expect(SIGN_IN_TIMEOUT_MS).toBeGreaterThanOrEqual(90_000);
  });
});
