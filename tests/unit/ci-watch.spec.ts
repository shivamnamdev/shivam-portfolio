import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { SUITES, buildInvocation, checkQaGuard } from '../../scripts/ci/suites.mjs';
import {
  ACADEMY, ROOT, WWW, ALLOWED_HOSTS, SIGN_IN_HOST, OLD_PATHS, PHASES, TLS_MIN_DAYS,
  isAllowedUrl, assertSafe, targetsFor, ogUrlOf, judge,
} from '../../scripts/ci/watch.mjs';

// Unit level: the rules of the nightly watch of the live addresses (docs/architecture/prod-watch.md). No browser, no network.
const A = `https://${ACADEMY}`;
const t = (phase: string, id: string) => (targetsFor(phase) as any[]).find((x) => x.id === id);
const signIn = (back: string) => `https://${SIGN_IN_HOST}/sign-in?redirect_url=${encodeURIComponent(back)}`;

test.describe('ci watch @unit', () => {
  test('[WATCH-UNIT-001] only https, only the three hosts, no credentials, no port, no look-alike host', () => {
    for (const h of ALLOWED_HOSTS) expect(isAllowedUrl(`https://${h}/x?y=1`)).toBe(true);
    for (const u of [
      `http://${ACADEMY}/`, 'https://example.com/', `https://${ACADEMY}.evil.com/`, `https://evil${ACADEMY}/`, `https://${SIGN_IN_HOST}/sign-in`,
      `https://user:pw@${ACADEMY}/`, `https://${ACADEMY}:8443/`, 'not a url', '',
    ]) expect(isAllowedUrl(u), u).toBe(false);
  });

  test('[WATCH-UNIT-002] a target can only read: GET, HEAD, or an empty POST to a webhook on academy; every other method and POST is refused', () => {
    expect(() => assertSafe({ id: 'a', method: 'GET', url: `${A}/` })).not.toThrow();
    expect(() => assertSafe({ id: 'b', method: 'HEAD', url: `${A}/` })).not.toThrow();
    expect(() => assertSafe({ id: 'c', method: 'POST', url: `${A}/api/webhooks/clerk` })).not.toThrow();
    expect(() => assertSafe({ id: 'd', method: 'POST', url: `${A}/api/webhooks/razorpay` })).not.toThrow();
    for (const method of ['PUT', 'PATCH', 'DELETE', 'OPTIONS', 'TRACE']) expect(() => assertSafe({ id: 'x', method, url: `${A}/` }), method).toThrow(/not allowed/);
    expect(() => assertSafe({ id: 'e', method: 'POST', url: `${A}/api/enroll-free` })).toThrow(/not allowed/);
    expect(() => assertSafe({ id: 'f', method: 'POST', url: `${A}/api/webhooks/clerk?x=1` })).toThrow(/not allowed/);
    expect(() => assertSafe({ id: 'g', method: 'POST', url: `https://${ROOT}/api/webhooks/clerk` })).toThrow(/not allowed/);
    expect(() => assertSafe({ id: 'h', method: 'GET', url: 'https://example.com/' })).toThrow(/host not allowed/);
  });

  test('[WATCH-UNIT-003] the dual phase holds exactly the planned checks, all safe, with a certificate check for each host', () => {
    expect(PHASES).toEqual(['dual', 'moved']);
    const list = targetsFor('dual') as any[];
    expect(list.map((x) => x.id)).toEqual([
      'academy-home', 'academy/courses', 'academy/labs', 'academy-privacy',
      'academy-protected/dashboard', 'academy-protected/learning', 'academy-protected/admin', 'academy-protected/api-docs',
      'academy-labs-api', 'academy-webhook/clerk', 'academy-webhook/razorpay',
      'root-to-www', 'www-home',
      `tls-${ACADEMY}`, `tls-${ROOT}`, `tls-${WWW}`,
    ]);
    for (const x of list.filter((y) => y.method !== 'TLS')) expect(() => assertSafe(x), x.id).not.toThrow();
    expect(list.filter((x) => x.method === 'POST').map((x) => x.url)).toEqual([`${A}/api/webhooks/clerk`, `${A}/api/webhooks/razorpay`]);
    expect(list.filter((x) => x.expect.kind === 'tls').every((x) => x.expect.minDays === TLS_MIN_DAYS)).toBe(true);
    expect(() => targetsFor('later')).toThrow(/unknown phase/);
  });

  test('[WATCH-UNIT-004] the moved phase keeps the academy checks and adds every old path on the root and www, each with a query that must survive', () => {
    const dual = (targetsFor('dual') as any[]).filter((x) => x.id.startsWith('academy'));
    const moved = targetsFor('moved') as any[];
    expect(moved.filter((x) => x.id.startsWith('academy'))).toEqual(dual);
    for (const host of [ROOT, WWW]) {
      for (const p of OLD_PATHS) {
        const x = moved.find((y) => y.id === `${host}${p}`);
        expect(x, `${host}${p}`).toBeTruthy();
        expect(x.url).toBe(`https://${host}${p}?watch=1`);
        const toAcademy = { kind: 'redirect', locationHost: ACADEMY, locationPath: p, keepQuery: 'watch=1' };
        if (host === WWW) expect(x.expect).toMatchObject(toAcademy);
        else expect(x.expect).toMatchObject({ kind: 'anyOf', of: [toAcademy, { kind: 'redirect', locationHost: WWW, locationPath: p, keepQuery: 'watch=1' }] });
      }
    }
    expect(moved.some((x) => x.id === 'root-to-www')).toBe(false);
    for (const x of moved.filter((y) => y.method !== 'TLS')) expect(() => assertSafe(x), x.id).not.toThrow();
  });

  test('[WATCH-UNIT-005] a page check passes on the right status, og:url and text, and fails with a reason on each mistake', () => {
    const home = t('dual', 'academy-home');
    const page = (og: string) => `<html><head><meta property="og:url" content="${og}"/></head><body>x</body></html>`;
    expect(judge(home, { status: 200, body: page(A) })).toMatchObject({ ok: true, observed: '200' });
    expect(judge(home, { status: 200, body: page(`${A}/`) }).ok).toBe(true);
    const old = judge(home, { status: 200, body: page(`https://${ROOT}`) });
    expect(old).toMatchObject({ ok: false, observed: `200, og:url ${ROOT}` });
    expect(judge(home, { status: 200, body: '<html></html>' }).observed).toBe('200, og:url missing');
    expect(judge(home, { status: 500, body: '' })).toMatchObject({ ok: false, reason: 'expected 200, got 500' });
    expect(judge(home, { status: 403, body: '' }).ok).toBe(false);   // a Vercel login wall
    const priv = t('dual', 'academy-privacy');
    expect(judge(priv, { status: 200, body: `purchase from <!-- -->${ACADEMY}<!-- -->.` }).ok).toBe(true);
    expect(judge(priv, { status: 200, body: `purchase from ${ROOT}` })).toMatchObject({ ok: false, reason: `the page does not contain "${ACADEMY}"` });
    const api = t('dual', 'academy-labs-api');
    expect(judge(api, { status: 200, body: '{"data":[]}' }).ok).toBe(true);
    expect(judge(api, { status: 200, body: '{"data":{}}' }).ok).toBe(false);
    expect(judge(api, { status: 200, body: '<html>' }).ok).toBe(false);
  });

  test('[WATCH-UNIT-006] a webhook must refuse an unsigned call with 400: 200, a redirect and a server error all fail', () => {
    const w = t('dual', 'academy-webhook/clerk');
    expect(judge(w, { status: 400 }).ok).toBe(true);
    for (const status of [200, 307, 401, 500]) expect(judge(w, { status }), String(status)).toMatchObject({ ok: false, reason: `expected 400, got ${status}` });
  });

  test('[WATCH-UNIT-007] a protected page must send an anonymous visitor to the sign-in host and back to the same address and path', () => {
    const p = t('dual', 'academy-protected/dashboard');
    expect(judge(p, { status: 307, location: signIn(`${A}/dashboard`) })).toMatchObject({ ok: true, observed: `307 -> ${SIGN_IN_HOST}/sign-in` });
    expect(judge(p, { status: 307, location: signIn(`https://${WWW}/dashboard`) }).ok).toBe(false);     // returns to the old address
    expect(judge(p, { status: 307, location: signIn(`${A}/learning`) }).ok).toBe(false);                 // wrong page
    expect(judge(p, { status: 307, location: `https://evil.example/sign-in?redirect_url=${encodeURIComponent(`${A}/dashboard`)}` }).ok).toBe(false);
    expect(judge(p, { status: 200, body: 'dashboard' })).toMatchObject({ ok: false, reason: 'expected a redirect, got 200' });
    expect(judge(p, { status: 307 }).ok).toBe(false);
  });

  test('[WATCH-UNIT-008] a redirect check needs the right host and path, and the query kept; a relative Location is read against the requested address', () => {
    const r = t('dual', 'root-to-www');
    expect(judge(r, { status: 307, location: `https://${WWW}/` })).toMatchObject({ ok: true, observed: `307 -> ${WWW}/` });
    expect(judge(r, { status: 308, location: `https://${WWW}/` }).ok).toBe(true);
    expect(judge(r, { status: 307, location: `https://${ACADEMY}/` }).ok).toBe(false);
    expect(judge(r, { status: 200 }).ok).toBe(false);
    const m = t('moved', `${WWW}/courses`);
    expect(judge(m, { status: 302, location: `${A}/courses?watch=1` }).ok).toBe(true);
    expect(judge(m, { status: 302, location: `${A}/courses?a=1&watch=1` }).ok).toBe(true);
    expect(judge(m, { status: 302, location: `${A}/courses` })).toMatchObject({ ok: false, observed: `302 -> ${ACADEMY}/courses (query lost)` });
    expect(judge(m, { status: 302, location: `${A}/labs?watch=1` }).ok).toBe(false);
    expect(judge(m, { status: 302, location: `https://${WWW}/courses?watch=1` }).ok).toBe(false);
    expect(judge(m, { status: 200, body: '' }).ok).toBe(false);
    expect(judge(r, { status: 307, location: '/' }).ok).toBe(false);   // relative to the root: still the root host, not www
  });

  test('[WATCH-UNIT-009] the root of the moved phase passes on the portfolio page that links to academy or on a redirect to www, and fails on neither', () => {
    const h = t('moved', `${ROOT}-home`);
    expect(judge(h, { status: 200, body: `<a href="${A}">Academy</a>` }).ok).toBe(true);
    expect(judge(h, { status: 307, location: `https://${WWW}/` }).ok).toBe(true);
    expect(judge(h, { status: 200, body: '<html>no link</html>' }).ok).toBe(false);
    expect(judge(h, { status: 404, body: '' }).ok).toBe(false);
  });

  test('[WATCH-UNIT-010] a certificate must have more than 14 days left; no certificate or a failed request is a failure', () => {
    const c = (targetsFor('dual') as any[]).find((x) => x.id === `tls-${ACADEMY}`);
    expect(judge(c, { tlsDaysLeft: 60 })).toMatchObject({ ok: true, observed: '60 days left' });
    expect(judge(c, { tlsDaysLeft: 15 }).ok).toBe(true);
    expect(judge(c, { tlsDaysLeft: 14 })).toMatchObject({ ok: false, reason: 'certificate has 14 days left, minimum 14' });
    expect(judge(c, { tlsDaysLeft: -2 }).ok).toBe(false);
    expect(judge(c, {}).ok).toBe(false);
    expect(judge(t('dual', 'academy-home'), { error: 'timeout of 15000ms exceeded' })).toMatchObject({ ok: false, reason: 'the request failed' });
  });

  test('[WATCH-UNIT-011] a row never carries a page body, a cookie, a token or a query string, even when the response held them', () => {
    const secret = 'SECRET-TOKEN-123';
    const rows = [
      judge(t('dual', 'academy-home'), { status: 200, body: `<meta property="og:url" content="https://${ROOT}"/> ${secret}`, cookie: secret }),
      judge(t('dual', 'academy-protected/admin'), { status: 307, location: `https://${SIGN_IN_HOST}/sign-in?token=${secret}&redirect_url=${encodeURIComponent(`${A}/admin`)}` }),
      judge(t('dual', 'academy-protected/admin'), { status: 307, location: `https://${SIGN_IN_HOST}/sign-in?token=${secret}` }),
      judge(t('moved', `${ROOT}/courses`), { status: 302, location: `${A}/courses?token=${secret}` }),
      judge(t('dual', 'academy-privacy'), { status: 200, body: secret }),
      judge(t('dual', 'academy-labs-api'), { status: 200, body: secret }),
    ];
    expect(rows.every((r) => !r.ok || r.id === 'moved')).toBeDefined();
    expect(JSON.stringify(rows)).not.toContain(secret);
  });

  test('[WATCH-UNIT-012] og:url is read from the meta tag in either attribute order, and an unknown expectation is an error, not a pass', () => {
    expect(ogUrlOf(`<meta property="og:url" content="${A}"/>`)).toBe(A);
    expect(ogUrlOf(`<meta content="${A}" property="og:url">`)).toBe(A);
    expect(ogUrlOf('<meta property="og:title" content="x"/>')).toBeNull();
    expect(ogUrlOf('')).toBeNull();
    expect(() => judge({ id: 'z', url: `${A}/`, expect: { kind: 'mystery' } }, { status: 200, location: `${A}/` })).toThrow(/unknown expectation/);
  });

  test('[WATCH-UNIT-013] the bare domain may go straight to academy or to www with the same path and query, but www must go straight to academy', () => {
    const root = t('moved', `${ROOT}/courses`);
    expect(judge(root, { status: 301, location: `${A}/courses?watch=1` }).ok).toBe(true);
    expect(judge(root, { status: 301, location: `https://${WWW}/courses?watch=1` }).ok).toBe(true);
    expect(judge(root, { status: 301, location: `https://${WWW}/labs?watch=1` }).ok).toBe(false);
    expect(judge(root, { status: 301, location: `https://${WWW}/courses` }).ok).toBe(false);
    const www = t('moved', `${WWW}/courses`);
    expect(judge(www, { status: 301, location: `${A}/courses?watch=1` }).ok).toBe(true);
    expect(judge(www, { status: 301, location: `https://${WWW}/courses?watch=1` }).ok).toBe(false);
  });

  test('[WATCH-UNIT-014] the watch suite has its own config and no database, the QA guard still refuses PROD_URL for it, and the main config never runs tests/watch', () => {
    expect(SUITES.watch.usesDatabase).toBe(false);
    expect(buildInvocation('watch').args.slice(0, 4)).toEqual(['playwright', 'test', '--config', 'playwright.watch.config.ts']);
    expect(buildInvocation('watch').args).toContain('tests/watch');
    expect(buildInvocation('watch').args.join(' ')).not.toContain('tests/prod');
    expect(checkQaGuard('watch', {}).ok).toBe(true);
    expect(checkQaGuard('watch', { PROD_URL: 'https://academy.shivamnamdev.com' }).ok).toBe(false);
    expect(fs.readFileSync('playwright.config.ts', 'utf8')).toContain("'**/tests/watch/**'");
    expect(fs.readFileSync('playwright.watch.config.ts', 'utf8')).toContain("testDir: './tests/watch'");
    for (const f of ['tests/watch/watch.spec.ts', 'scripts/ci/watch.mjs']) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/method:\s*['"](PUT|PATCH|DELETE)['"]/);
  });

  test('[WATCH-UNIT-015] the watch pipeline binds no credential, takes no QA lock, reads no .env file and has the WATCH_PHASE choice; the runbook and the Blueprint name it', () => {
    const f = fs.readFileSync('jenkins/Jenkinsfile.watch', 'utf8');
    expect(f).not.toContain('credentialsId');
    expect(f).not.toContain('lock(');
    expect(f.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')).not.toMatch(/\.env/);   // the header comment may say "no .env file"
    expect(f).toContain("choice(name: 'WATCH_PHASE', choices: ['dual', 'moved']");
    expect(f).toContain('node scripts/ci/run-suite.mjs watch');
    expect(f).toContain('npm ci && rm -rf allure-results allure-report');
    expect(f).toContain("reportName: 'Allure Report', reportDir: 'allure-report'");
    expect(f).toContain("reportName: 'Playwright Report', reportDir: 'playwright-report'");
    expect(f).toContain('node scripts/ci/run-summary.mjs --suite watch || true');
    expect(fs.readFileSync('docs/architecture/local-jenkins-runbook.md', 'utf8')).toContain('shivam-watch');
    expect(fs.readFileSync('docs/architecture/local-jenkins.md', 'utf8')).toContain('shivam-watch');
  });
});
