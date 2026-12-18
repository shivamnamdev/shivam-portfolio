// Server-only. Razorpay sometimes answers 429 "Too many requests" for a moment. In /api/verify-payment the learner has already paid,
// so a short retry is better than a 500 that leaves them without the course (SCP-164).
// Only a 429 is retried, and only a few times: every other error reaches the caller unchanged.
const DELAYS_MS = [400, 800, 1600];

export async function withRateLimitRetry<T>(
  call: () => Promise<T>,
  sleep: (ms: number) => Promise<unknown> = (ms) => new Promise((done) => setTimeout(done, ms)),
): Promise<T> {
  for (const delay of DELAYS_MS) {
    try {
      return await call();
    } catch (e) {
      if ((e as { statusCode?: number })?.statusCode !== 429) throw e;
      await sleep(delay);
    }
  }
  return call();
}
