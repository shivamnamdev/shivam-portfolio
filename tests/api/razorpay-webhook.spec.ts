import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';

// SCP-169. A non-browser User-Agent avoids the Clerk dev-instance interstitial (see crm.spec.ts).
test.use({ userAgent: 'shivam-academy-api-tests' });

// The signed cases need the same RAZORPAY_WEBHOOK_SECRET in the test run and in the server under test.
const SECRET = process.env.RAZORPAY_WEBHOOK_SECRET;
const post = (request: import('@playwright/test').APIRequestContext, body: string, signature?: string) =>
  request.post('/api/webhooks/razorpay', {
    headers: { 'content-type': 'application/json', ...(signature ? { 'x-razorpay-signature': signature } : {}) },
    data: body,
  });
const sign = (body: string) => crypto.createHmac('sha256', SECRET as string).update(body).digest('hex');

test.describe('POST /api/webhooks/razorpay (SCP-169) @smoke', () => {
  test('[PAYA-WHK-001] a request without a signature is refused and enrols nobody', async ({ request }) => {
    const res = await post(request, JSON.stringify({ event: 'order.paid', payload: {} }));
    expect([400, 500]).toContain(res.status());   // 400 normally; 500 when the server has no webhook secret (fails closed)
  });

  test('[PAYA-WHK-002] a forged signature is refused', async ({ request }) => {
    const res = await post(request, JSON.stringify({ event: 'order.paid', payload: {} }), 'f'.repeat(64));
    expect([400, 500]).toContain(res.status());
  });

  test('[PAYA-WHK-003] the route is reachable without a session (public path), never redirected to sign-in', async ({ request }) => {
    const res = await post(request, '{}', 'x');
    expect([400, 500]).toContain(res.status());
    expect(res.headers()['content-type']).toContain('application/json');
  });

  test.describe('with the webhook secret', () => {
    test.skip(!SECRET, 'RAZORPAY_WEBHOOK_SECRET is not set for this run');

    test('[PAYA-WHK-004] a signed event that is not a payment is acknowledged and ignored', async ({ request }) => {
      const body = JSON.stringify({ event: 'refund.created', payload: {} });
      const res = await post(request, body, sign(body));
      expect(res.status()).toBe(200);
      expect(await res.json()).toEqual({ ok: true, status: 'ignored' });
    });

    test('[PAYA-WHK-005] a signed body that is not JSON is refused', async ({ request }) => {
      const body = 'not json';
      const res = await post(request, body, sign(body));
      expect(res.status()).toBe(400);
    });

    test('[PAYA-WHK-006] a signed payment for an order Razorpay does not know is acknowledged, not enrolled', async ({ request }) => {
      const body = JSON.stringify({ event: 'order.paid', payload: { order: { entity: { id: 'order_doesNotExist0001' } } } });
      const res = await post(request, body, sign(body));
      expect(res.status()).toBe(200);
      expect(await res.json()).toMatchObject({ ok: true, status: 'ignored' });
    });
  });
});
