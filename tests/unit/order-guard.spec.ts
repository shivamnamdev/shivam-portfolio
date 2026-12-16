import { test, expect } from '@playwright/test';
import { refuseIfEnrolled } from '../../lib/orderGuard';

test.describe('order guard (SCP-160)', () => {
  test('[ORD-UNIT-001] a learner who does not own the course may get an order', async () => {
    expect(await refuseIfEnrolled(async () => false)).toBeNull();
  });

  test('[ORD-UNIT-002] a learner who owns the course is refused with 409', async () => {
    expect(await refuseIfEnrolled(async () => true)).toEqual({ status: 409, error: 'You are already enrolled in this course.' });
  });

  test('[ORD-UNIT-003] a failed lookup fails closed with 503 and does not leak the cause', async () => {
    const quiet = console.error;
    console.error = () => {};
    try {
      expect(await refuseIfEnrolled(async () => { throw new Error('db is down'); })).toEqual({ status: 503, error: 'We could not check your enrollment. Please try again in a moment.' });
    } finally {
      console.error = quiet;
    }
  });
});
