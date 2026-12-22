import { test, expect } from '@playwright/test';
import { createLatestOnly } from '../../lib/latestOnly';

test.describe('latestOnly @unit', () => {
  test('[LAT-UNIT-001] a single request is the latest', () => {
    const latest = createLatestOnly();
    expect(latest.start()()).toBe(true);
  });

  test('[LAT-UNIT-002] an older request is no longer the latest once a newer one starts', () => {
    const latest = createLatestOnly();
    const first = latest.start();
    const second = latest.start();
    expect(first()).toBe(false);
    expect(second()).toBe(true);
  });

  test('[LAT-UNIT-003] answers arriving in reverse order: only the last started request is applied', async () => {
    const latest = createLatestOnly();
    const applied: string[] = [];
    const run = async (code: string, delayMs: number) => {
      const isLatest = latest.start();
      await new Promise(r => setTimeout(r, delayMs));
      if (isLatest()) applied.push(code);
    };
    await Promise.all([run('A', 30), run('B', 5), run('C', 15)]);
    expect(applied).toEqual(['C']);
  });

  test('[LAT-UNIT-004] two separate trackers do not affect each other', () => {
    const a = createLatestOnly();
    const b = createLatestOnly();
    const fromA = a.start();
    b.start();
    expect(fromA()).toBe(true);
  });
});
