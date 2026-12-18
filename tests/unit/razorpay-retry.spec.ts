import { test, expect } from '@playwright/test';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import Razorpay from 'razorpay';
import { withRateLimitRetry } from '../../lib/razorpayRetry';

// The real Razorpay SDK against a local server, so the error shape under test is the one the SDK really throws.
async function withRazorpay(statuses: number[], run: (fetchOrder: () => Promise<unknown>, calls: () => number) => Promise<void>) {
  let calls = 0;
  const server = http.createServer((_req, res) => {
    const status = statuses[Math.min(calls++, statuses.length - 1)];
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(status === 200 ? { id: 'order_test' } : { error: { code: 'BAD_REQUEST_ERROR', description: `status ${status}` } }));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const rzp = new Razorpay({ key_id: 'rzp_test_unit', key_secret: 'unit' });
  const { rq } = (rzp as unknown as { api: { rq: { defaults: { baseURL: string; proxy: false } } } }).api;
  rq.defaults.baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  rq.defaults.proxy = false;
  const waits: number[] = [];
  try {
    await run(() => withRateLimitRetry(() => rzp.orders.fetch('order_test'), async (ms) => { waits.push(ms); }), () => calls);
  } finally {
    server.close();
  }
}

test.describe('Razorpay rate-limit retry (SCP-164)', () => {
  test('[RZP-UNIT-001] an answer on the first try is returned after one call', async () => {
    await withRazorpay([200], async (fetchOrder, calls) => {
      expect(await fetchOrder()).toMatchObject({ id: 'order_test' });
      expect(calls()).toBe(1);
    });
  });

  test('[RZP-UNIT-002] one 429 and then an answer returns the order', async () => {
    await withRazorpay([429, 200], async (fetchOrder, calls) => {
      expect(await fetchOrder()).toMatchObject({ id: 'order_test' });
      expect(calls()).toBe(2);
    });
  });

  test('[RZP-UNIT-003] the last allowed retry still counts', async () => {
    await withRazorpay([429, 429, 429, 200], async (fetchOrder, calls) => {
      expect(await fetchOrder()).toMatchObject({ id: 'order_test' });
      expect(calls()).toBe(4);
    });
  });

  test('[RZP-UNIT-004] a rate limit that does not lift is thrown after four calls, not retried forever', async () => {
    await withRazorpay([429], async (fetchOrder, calls) => {
      await expect(fetchOrder()).rejects.toMatchObject({ statusCode: 429 });
      expect(calls()).toBe(4);
    });
  });

  test('[RZP-UNIT-006] the waits between tries grow: 400, 800 and 1600 ms', async () => {
    const waits: number[] = [];
    await expect(withRateLimitRetry(async () => { throw { statusCode: 429 }; }, async (ms) => { waits.push(ms); })).rejects.toMatchObject({ statusCode: 429 });
    expect(waits).toEqual([400, 800, 1600]);
  });

  for (const status of [400, 401, 404, 500]) {
    test(`[RZP-UNIT-005] a ${status} is not retried and reaches the caller unchanged`, async () => {
      await withRazorpay([status, 200], async (fetchOrder, calls) => {
        await expect(fetchOrder()).rejects.toMatchObject({ statusCode: status });
        expect(calls()).toBe(1);
      });
    });
  }
});
