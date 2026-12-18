import { test, expect } from '@playwright/test';
import { settleOrder, type OrderLike, type SettleDeps } from '../../lib/settleOrder';

const PAID: OrderLike = { amount: 49900, currency: 'INR', status: 'paid', notes: { userId: 'user_1', courseSlug: 'python-beginners', couponCode: 'SAVE10', planId: 'p1' } };

// In-memory stand-ins: enrolment is a set, so a second grant for the same learner and course answers created = false like the database.
function fake(order: OrderLike | Error = PAID, over: Partial<SettleDeps> = {}) {
  const owned = new Set<string>();
  const log = { coupons: [] as (string | null)[], mails: 0, grants: 0 };
  const deps: SettleDeps = {
    fetchOrder: async () => { if (order instanceof Error) throw order; return order; },
    getCourse: async (slug, planId) => (slug === 'python-beginners' ? { slug, title: 'Python', plan: planId === 'p1' ? { id: 'p1', name: 'Pro' } : null } : null),
    getBuyer: async () => ({ name: 'Asha', email: 'asha@example.com' }),
    grant: async (i) => { log.grants++; const k = `${i.userId}|${i.courseSlug}`; const created = !owned.has(k); owned.add(k); return { created }; },
    spendCoupon: async (code) => { log.coupons.push(code); },
    whatsappLink: async () => 'https://chat.example/x',
    sendWelcome: async () => { log.mails++; },
    ...over,
  };
  return { deps, log };
}

test.describe('settleOrder (SCP-169)', () => {
  test('[SET-UNIT-001] a paid order enrols the learner, spends the coupon and sends one mail', async () => {
    const { deps, log } = fake();
    expect(await settleOrder('order_1', deps)).toEqual({ ok: true, status: 'enrolled', whatsappLink: 'https://chat.example/x' });
    expect(log).toEqual({ coupons: ['SAVE10'], mails: 1, grants: 1 });
  });

  test('[SET-UNIT-002] the same order twice (webhook after verify-payment) enrols once, spends the coupon once, mails once', async () => {
    const { deps, log } = fake();
    expect((await settleOrder('order_1', deps, { expectUserId: 'user_1' }))).toMatchObject({ ok: true, status: 'enrolled' });
    expect((await settleOrder('order_1', deps, { requirePaid: true }))).toMatchObject({ ok: true, status: 'already' });
    expect(log.mails).toBe(1);
    expect(log.coupons).toEqual(['SAVE10', null]);   // the second call passes no code, so nothing is spent twice
  });

  test('[SET-UNIT-003] requirePaid refuses an order that is not paid, and enrols nobody', async () => {
    const { deps, log } = fake({ ...PAID, status: 'created' });
    expect(await settleOrder('order_1', deps, { requirePaid: true })).toEqual({ ok: false, httpStatus: 409, error: 'Order is not paid' });
    expect(log.grants).toBe(0);
  });

  test('[SET-UNIT-004] without requirePaid the status is not checked (verify-payment trusts its own signature)', async () => {
    const { deps } = fake({ ...PAID, status: 'attempted' });
    expect(await settleOrder('order_1', deps)).toMatchObject({ ok: true });
  });

  test('[SET-UNIT-005] an order without course or buyer notes is refused with 400', async () => {
    for (const notes of [null, {}, { userId: 'user_1' }, { courseSlug: 'python-beginners' }] as (Record<string, string> | null)[]) {
      const { deps, log } = fake({ ...PAID, notes });
      expect(await settleOrder('order_1', deps)).toMatchObject({ ok: false, httpStatus: 400 });
      expect(log.grants).toBe(0);
    }
  });

  test('[SET-UNIT-006] an order of another learner is refused with 403 when an owner is expected', async () => {
    const { deps, log } = fake();
    expect(await settleOrder('order_1', deps, { expectUserId: 'user_2' })).toMatchObject({ ok: false, httpStatus: 403 });
    expect(log.grants).toBe(0);
  });

  test('[SET-UNIT-007] an unknown course is refused with 400', async () => {
    const { deps } = fake({ ...PAID, notes: { ...PAID.notes, courseSlug: 'gone' } });
    expect(await settleOrder('order_1', deps)).toMatchObject({ ok: false, httpStatus: 400, error: 'Course not found' });
  });

  test('[SET-UNIT-008] Razorpay 400 and 404 for the order id answer 404; other errors are thrown', async () => {
    for (const statusCode of [400, 404]) {
      const { deps } = fake(Object.assign(new Error('x'), { statusCode }));
      expect(await settleOrder('order_x', deps)).toMatchObject({ ok: false, httpStatus: 404 });
    }
    for (const statusCode of [429, 500]) {
      const { deps } = fake(Object.assign(new Error('x'), { statusCode }));
      await expect(settleOrder('order_x', deps)).rejects.toThrow();
    }
  });

  test('[SET-UNIT-009] a failing mail never undoes the enrolment', async () => {
    const { deps } = fake(PAID, { sendWelcome: async () => { throw new Error('smtp down'); } });
    expect(await settleOrder('order_1', deps)).toMatchObject({ ok: true, status: 'enrolled' });
  });

  test('[SET-UNIT-010] a buyer Clerk cannot find is still enrolled, with fallback details and no mail', async () => {
    let granted: { userName: string; userEmail: string } | undefined;
    const { deps, log } = fake(PAID, { getBuyer: async () => null, grant: async (i) => { granted = i; return { created: true }; } });
    expect(await settleOrder('order_1', deps)).toMatchObject({ ok: true, status: 'enrolled' });
    expect(granted).toMatchObject({ userName: 'Student', userEmail: 'Unknown Email' });
    expect(log.mails).toBe(0);
  });

  test('[SET-UNIT-011] a database failure on enrolment is thrown so the webhook answers 500 and Razorpay retries', async () => {
    const { deps } = fake(PAID, { grant: async () => { throw new Error('db down'); } });
    await expect(settleOrder('order_1', deps)).rejects.toThrow('db down');
  });
});
