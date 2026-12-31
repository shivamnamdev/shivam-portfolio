import { test, expect } from '@playwright/test';
import { EMAIL } from '../support/personas';
import { requireSeed } from '../support/guards';
import { API_UA, sessionFor, type Session } from '../support/api';
import { BASE, clearWriteLimits, cleanupAdminApi, cohort, course } from '../support/adminApi';
import { adminDb } from '../support/db';
import { clerkUserId } from '../support/clerk';

// Mail screen (docs/architecture/admin-mail.md). Needs docs/testing/sql/step8-notifications.sql on the QA project.
// These tests never send a real e-mail: they check every refusal and that a refusal sends and records nothing. The real send is a manual case.
const COURSE = 'qa-aapi-ml-course';
const COHORT = 'qa-aapi-ml-batch';
const T = 'QA-AAPI mail ';
const ID = '3f2b8c1e-5d4a-4c1b-9e7f-0a1b2c3d4e5f';
const mail = (extra: object = {}) => ({ requestId: ID, title: `${T}new home`, body: 'Hello **there**.', target: { kind: 'cohort', cohortSlug: COHORT }, expectedCount: 1, ...extra });

test.describe('AAPI mail @regression', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(async () => { test.setTimeout(90_000); requireSeed(); await clearWriteLimits(); });
  let admin: Session; let startedAt = ''; let missingTables = false;
  test.beforeAll(async ({ browser }) => {
    startedAt = new Date().toISOString();
    missingTables = !!(await adminDb().from('notifications').select('id').limit(1)).error;
    admin = await sessionFor(browser, EMAIL.admin);
    await admin.request.post(`${BASE}/courses`, { data: course(COURSE) });
    await admin.request.post(`${BASE}/cohorts`, { data: cohort(COHORT, COURSE) });
  });
  test.afterAll(async () => {
    const db = adminDb();
    await db.from('notifications').delete().like('title', `${T}%`);
    await db.from('admin_audit').delete().eq('resource', 'mail').gte('at', startedAt);
    await cleanupAdminApi(); await clearWriteLimits(); await admin?.close();
  });
  test.beforeEach(() => { test.skip(missingTables, 'run docs/testing/sql/step8-notifications.sql on this Supabase project first'); });
  const post = (p: string, data: object) => admin.request.post(`${BASE}${p}`, { data });

  test('[AAPI-MAIL-001] recipients: a learner target counts one person, an empty cohort says nobody, an admins target and extra fields are refused', async () => {
    const one = await (await post('/mail/recipients', { target: { kind: 'user', userId: await clerkUserId(EMAIL.edu) } })).json();
    expect(one.data).toMatchObject({ count: 1, sampleSize: 5, blocker: null });
    expect(one.data.caps.announcement).toBeGreaterThan(0);
    expect(one.data.caps.daily).toBeGreaterThanOrEqual(one.data.caps.announcement);
    expect(one.data.sample.length).toBeLessThanOrEqual(5);
    const none = await (await post('/mail/recipients', { target: { kind: 'cohort', cohortSlug: COHORT } })).json();
    expect(none.data.count).toBe(0);
    expect(none.data.blocker).toMatch(/nobody/);
    expect((await post('/mail/recipients', { target: { kind: 'admins' } })).status()).toBe(400);
    expect((await post('/mail/recipients', { target: { kind: 'all' }, to: 'a@b.com' })).status()).toBe(400);
  });

  test('[AAPI-MAIL-002] send: every bad input is refused and nothing is stored or logged', async () => {
    const refused = async (extra: object, status: number, name: string) => expect((await post('/mail/send', mail(extra))).status(), name).toBe(status);
    await refused({ requestId: 'nope' }, 400, 'bad request id');
    await refused({ title: '<b>x</b>' }, 400, 'html title');
    await refused({ title: 'a\r\nBcc: x@y.com' }, 400, 'line break in the title');
    await refused({ body: 'x'.repeat(2001) }, 400, 'long body');
    await refused({ link: 'javascript:alert(1)' }, 400, 'bad link');
    await refused({ to: ['a@b.com'] }, 400, 'recipients in the request');
    await refused({ target: { kind: 'admins' } }, 400, 'admins target');
    await refused({ expectedCount: 0 }, 400, 'no count');
    await refused({ target: { kind: 'cohort', cohortSlug: 'qa-aapi-no-such-cohort' } }, 422, 'unknown cohort');
    await refused({ expectedCount: 5 }, 409, 'an empty cohort against a count of 5 is a changed audience');
    const stored = await adminDb().from('notifications').select('id').like('title', `${T}%`);
    expect(stored.data ?? []).toHaveLength(0);
    const audit = await adminDb().from('admin_audit').select('action').eq('resource', 'mail').gte('at', startedAt);
    expect(audit.data ?? []).toHaveLength(0);
  });

  test('[AAPI-MAIL-003] send: a count that changed since the owner looked is a 409, also for an empty cohort; neither sends nor records', async () => {
    const changed = await post('/mail/send', mail({ target: { kind: 'user', userId: await clerkUserId(EMAIL.edu) }, expectedCount: 2 }));
    expect(changed.status()).toBe(409);
    expect((await changed.json()).error.message).toMatch(/audience changed/);
    const empty = await post('/mail/send', mail({ expectedCount: 1 }));
    expect(empty.status()).toBe(409);
    expect((await adminDb().from('notifications').select('id').like('title', `${T}%`)).data ?? []).toHaveLength(0);
  });

  test('[AAPI-MAIL-004] only the owner: no API key can read recipients, send, test or see the history', async ({ request }) => {
    const mk = async (level: 'admin' | 'staff') => ({ 'User-Agent': API_UA, Authorization: `Bearer ${(await (await post('/api-keys', { name: `QA-AAPI mail ${level}`, level })).json()).data.token}` });
    for (const headers of [await mk('admin'), await mk('staff')]) {
      expect((await request.post(`${BASE}/mail/recipients`, { headers, data: { target: { kind: 'all' } } })).status()).toBe(403);
      expect((await request.post(`${BASE}/mail/send`, { headers, data: mail() })).status()).toBe(403);
      expect((await request.post(`${BASE}/mail/test`, { headers, data: { title: 'T', body: 'B' } })).status()).toBe(403);
      expect((await request.get(`${BASE}/mail/history`, { headers })).status()).toBe(403);
    }
  });

  test('[AAPI-MAIL-005] the test mail takes no address and a bad body is refused before anything is sent; the history holds no addresses', async () => {
    expect((await post('/mail/test', { title: 'T', body: 'B', to: 'someone@example.com' })).status()).toBe(400);
    expect((await post('/mail/test', { title: '', body: 'B' })).status()).toBe(400);
    const h = await (await admin.request.get(`${BASE}/mail/history`)).json();
    expect(Array.isArray(h.data.items)).toBe(true);
    expect(JSON.stringify(h.data)).not.toMatch(/@/);
    for (const i of h.data.items) expect(Object.keys(i).sort()).toEqual(['emailRecipients', 'emailSentAt', 'id', 'target', 'title']);
  });
});
