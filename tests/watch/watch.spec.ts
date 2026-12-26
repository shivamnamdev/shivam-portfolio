import { test, expect } from '@playwright/test';
import tls from 'node:tls';
import { targetsFor, assertSafe, judge, PHASES } from '../../scripts/ci/watch.mjs';

// The nightly watch of the live addresses (docs/architecture/prod-watch.md). READ-ONLY: GET and HEAD, plus one empty POST to each webhook that must be refused.
// No sign-in, no key, no cookie. Every target is checked by assertSafe before a request is made; redirects are never followed (maxRedirects 0).
// Run: node scripts/ci/run-suite.mjs watch   (WATCH_PHASE=dual by default; moved after the root domain has gone to the portfolio)
const PHASE = process.env.WATCH_PHASE ?? 'dual';
const UA = 'shivam-watch/1';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function certificateDaysLeft(host: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const s = tls.connect({ host, port: 443, servername: host, timeout: 15_000 }, () => {
      const to = s.getPeerCertificate()?.valid_to;
      s.end();
      resolve(to ? Math.floor((new Date(to).getTime() - Date.now()) / 86_400_000) : undefined);
    });
    s.on('error', () => resolve(undefined));
    s.on('timeout', () => { s.destroy(); resolve(undefined); });
  });
}

test.describe(`watch of the live addresses, phase ${PHASE} @watch`, () => {
  test('[WATCH-000] the phase is one the rules know', () => {
    expect(PHASES, `WATCH_PHASE=${PHASE}`).toContain(PHASE);
  });

  for (const target of PHASES.includes(PHASE) ? (targetsFor(PHASE) as any[]) : []) {
    test(`[WATCH] ${target.id}`, async ({ request }) => {
      let seen: any;
      if (target.method === 'TLS') {
        seen = { tlsDaysLeft: await certificateDaysLeft(new URL(target.url).hostname) };
      } else {
        assertSafe(target);
        const send = async () => {
          const res = await request.fetch(target.url, {
            method: target.method, maxRedirects: 0, timeout: 15_000, failOnStatusCode: false,
            headers: { 'user-agent': UA, ...(target.method === 'POST' ? { 'content-type': 'application/json' } : {}) },
            ...(target.method === 'POST' ? { data: '{}' } : {}),
          });
          const wantsBody = target.expect.kind === 'status' || target.expect.kind === 'anyOf';
          return { status: res.status(), location: res.headers()['location'], body: wantsBody ? await res.text() : '' };
        };
        try { seen = await send(); } catch (e1) {
          await sleep(5_000);   // one retry, for a network error only
          try { seen = await send(); } catch (e2) { seen = { error: String((e2 as Error).message ?? e2).split('\n')[0] }; }
        }
        await sleep(200);
      }
      const row = judge(target, seen);
      expect.soft(row.ok, `${target.id}: ${row.reason} (saw ${row.observed})`).toBe(true);
    });
  }

});
