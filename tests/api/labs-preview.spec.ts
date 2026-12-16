import { test, expect } from '@playwright/test';
import { EMAIL } from '../support/personas';
import { requireSeed } from '../support/guards';
import { sessionFor, type Session } from '../support/api';
import { adminDb } from '../support/db';
import { splitDayTitle } from '../../lib/labs/dayTitle';

// The admin's Labs learner preview (docs/architecture/labs-import-and-preview.md section 4): GET /api/labs/challenges/{slug}?draft=1 gives the
// admin the DRAFT of any challenge, shaped like the learner answer, and nobody else. Reads the QA database; writes nothing.
test.describe('Labs preview API @regression', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(() => { test.setTimeout(120_000); requireSeed(); });
  let admin: Session;
  let learner: Session;
  let draft: { key: string; doc: any } | null = null;
  test.beforeAll(async ({ browser }) => {
    admin = await sessionFor(browser, EMAIL.admin);
    learner = await sessionFor(browser, EMAIL.edu);
    const rows = (await adminDb().from('content_docs').select('key, doc').eq('kind', 'lab_challenge').eq('status', 'draft').limit(1)).data ?? [];
    draft = rows[0] ?? null;
  });
  test.afterAll(async () => { await admin?.close(); await learner?.close(); });
  const url = (slug: string, q = '?draft=1') => `/api/labs/challenges/${slug}${q}`;

  test('[LABP-API-001] a guest and a signed-in learner are refused the draft (403), and the public answer stays not found', async ({ request }) => {
    test.skip(!draft, 'no draft challenge on this database');
    expect((await request.get(url(draft!.key))).status()).toBe(403);
    const res = await learner.request.get(url(draft!.key));
    expect(res.status()).toBe(403);
    expect(JSON.stringify(await res.json())).not.toContain(draft!.doc.draft.statementMd.slice(0, 40));
    expect((await request.get(url(draft!.key, ''))).status()).toBe(404);                 // no fallback to the draft without the flag
    expect((await learner.request.get(url(draft!.key, ''))).status()).toBe(404);
  });

  test('[LABP-API-002] the admin gets the draft with its preview state, and no hidden expected output, hint text or solution', async () => {
    test.skip(!draft, 'no draft challenge on this database');
    const res = await admin.request.get(url(draft!.key));
    expect(res.status()).toBe(200);
    const body = await res.json();
    const d = body.data;
    expect(d).toMatchObject({ slug: draft!.key, trackSlug: draft!.doc.trackSlug, title: splitDayTitle(draft!.doc.draft.title).title, history: [], preview: { status: 'draft', live: false } });
    expect(d.preview.note).toContain('A draft');
    for (const k of ['solution', 'hints', 'checks']) expect(d[k], k).toBeUndefined();
    const text = JSON.stringify(body);
    for (const c of draft!.doc.draft.checks.filter((x: any) => x.visibility === 'hidden')) if (c.expected) expect(text).not.toContain(JSON.stringify(c.expected).slice(1, -1));
    if (draft!.doc.draft.solution?.code) expect(text).not.toContain(JSON.stringify(draft!.doc.draft.solution.code).slice(1, -1));
    for (const h of draft!.doc.draft.hints ?? []) expect(text).not.toContain(h);
  });

  test('[LABP-API-003] the admin draft read of an unknown or malformed slug is not found', async () => {
    expect((await admin.request.get(url('labp-no-such-challenge'))).status()).toBe(404);
    expect((await admin.request.get(url('Bad%20Slug'))).status()).toBe(404);
  });
});
