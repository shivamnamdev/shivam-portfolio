import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';
import { orderIdFromEvent, verifyWebhookSignature } from '../../lib/razorpayWebhook';

const SECRET = 'whsec_unit_test';
const sign = (body: string, secret = SECRET) => crypto.createHmac('sha256', secret).update(body).digest('hex');

test.describe('Razorpay webhook signature (SCP-169)', () => {
  const body = JSON.stringify({ event: 'order.paid', payload: {} });

  test('[RZW-UNIT-001] a signature made with the secret over the raw body is accepted', () => {
    expect(verifyWebhookSignature(body, sign(body), SECRET)).toBe(true);
  });

  test('[RZW-UNIT-002] a changed body is refused', () => {
    expect(verifyWebhookSignature(body + ' ', sign(body), SECRET)).toBe(false);
  });

  test('[RZW-UNIT-003] a signature made with another secret is refused', () => {
    expect(verifyWebhookSignature(body, sign(body, 'other'), SECRET)).toBe(false);
  });

  test('[RZW-UNIT-004] a missing, empty or wrong-length signature is refused', () => {
    expect(verifyWebhookSignature(body, null, SECRET)).toBe(false);
    expect(verifyWebhookSignature(body, undefined, SECRET)).toBe(false);
    expect(verifyWebhookSignature(body, '', SECRET)).toBe(false);
    expect(verifyWebhookSignature(body, 'abc', SECRET)).toBe(false);
  });

  test('[RZW-UNIT-005] no secret refuses everything, even a signature made with an empty secret', () => {
    expect(verifyWebhookSignature(body, sign(body, ''), '')).toBe(false);
    expect(verifyWebhookSignature(body, sign(body, ''), undefined)).toBe(false);
  });
});

test.describe('Razorpay webhook event (SCP-169)', () => {
  test('[RZW-UNIT-006] order.paid gives the order id', () => {
    expect(orderIdFromEvent({ event: 'order.paid', payload: { order: { entity: { id: 'order_1' } }, payment: { entity: { order_id: 'order_1' } } } })).toBe('order_1');
  });

  test('[RZW-UNIT-007] payment.captured gives the order id of the payment', () => {
    expect(orderIdFromEvent({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_2' } } } })).toBe('order_2');
  });

  test('[RZW-UNIT-008] other events give null, even with an order id inside', () => {
    expect(orderIdFromEvent({ event: 'payment.failed', payload: { payment: { entity: { order_id: 'order_3' } } } })).toBeNull();
    expect(orderIdFromEvent({ event: 'refund.created', payload: {} })).toBeNull();
  });

  test('[RZW-UNIT-009] a handled event without an order id, or a malformed event, gives null', () => {
    expect(orderIdFromEvent({ event: 'order.paid', payload: {} })).toBeNull();
    expect(orderIdFromEvent({ event: 'payment.captured', payload: { payment: { entity: { order_id: 42 } } } })).toBeNull();
    expect(orderIdFromEvent(null)).toBeNull();
    expect(orderIdFromEvent('order.paid')).toBeNull();
    expect(orderIdFromEvent({ event: 7 })).toBeNull();
  });
});
