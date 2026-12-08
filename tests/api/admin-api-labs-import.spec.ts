import { test, expect } from '@playwright/test';
import { EMAIL } from '../support/personas';
import { requireSeed } from '../support/guards';
import { sessionFor, type Session } from '../support/api';
import { BASE, clearWriteLimits } from '../support/adminApi';
import { adminDb } from '../support/db';

// Open Labs slice L6 (SCP-142): the import of the courses' labs (POST /import/labs) and the Labs report (GET /reports/labs). Needs SQL step 11a
// on QA for the apply step (lab kinds in content_docs). The apply step imports only the Git course (two labs, no Python run, files read from
// GitHub), and removes what it made; if QA already holds those drafts the apply step leaves them alone and only checks "exists".
const GIT = 'git-beginner-batch-1';
const TRACK = `${GIT}-git-practice`;
const SLUGS = [`${GIT}-git-day-01-init-add-commit`, `${GIT}-git-day-02-diff-show-log`];
const URL = `${BASE}/import/labs`;

test.describe('AAPI labs import and report (L6) @regression', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(async () => { test.setTimeout(120_000); requireSeed(); await clearWriteLimits(); });
  let admin: Session;
  const made: string[] = [];
  let madeTrack = false;
  test.beforeAll(async ({ browser }) => { admin = await sessionFor(browser, EMAIL.admin); });
  test.afterAll(async () => {
    if (made.length) await adminDb().from('content_docs').delete().eq('kind', 'lab_challenge').in('key', made);
    if (madeTrack) await adminDb().from('content_docs').delete().eq('kind', 'lab_track').eq('key', TRACK);
    if (made.length || madeTrack) await adminDb().from('admin_audit').delete().in('resource_id', [...made, TRACK]);
    await clearWriteLimits(); await admin?.close();
  });
  const labRows = async () => (await adminDb().from('content_docs').select('key, kind, status').in('kind', ['lab_challenge', 'lab_track'])).data ?? [];

  test('[AAPI-LABI-001] a visitor is refused (401) on the import and the report', async ({ request }) => {
    expect((await request.post(URL, { data: {} })).status()).toBe(401);
    expect((await request.get(`${BASE}/reports/labs`)).status()).toBe(401);
  });

  test('[AAPI-LABI-002] a dry run lists every assignment of the data files with its action, writes nothing, and refuses bad input', async () => {
    const before = await labRows();
    const res = await admin.request.post(URL, { data: {} });
    expect(res.status()).toBe(200);
    const body = (await res.json()).data;
    expect(body).toMatchObject({ dryRun: true, created: 0 });
    expect(new Set(body.results.map((r: { course: string }) => r.course))).toEqual(new Set(['python-beginners', 'python-beginners-batch-2', GIT]));
    for (const r of body.results) expect(['create', 'exists', 'skipped']).toContain(r.action);
    expect(body.results.filter((r: { kind: string }) => r.kind === 'git').map((r: { slug: string }) => r.slug)).toEqual(SLUGS);
    expect(body.results.some((r: { action: string; notes: string[] }) => r.action === 'skipped' && r.notes[0].includes('Word file'))).toBe(true);
    expect(body.remaining).toBe(body.results.filter((r: { action: string }) => r.action === 'create').length);
    expect(await labRows()).toEqual(before);
    expect((await admin.request.post(URL, { data: { courses: ['not-a-course'] } })).status()).toBe(400);
    expect((await admin.request.post(URL, { data: { apply: 'yes' } })).status()).toBe(400);
    expect((await admin.request.post(URL, { data: { courses: [] } })).status()).toBe(400);
  });

  test('[AAPI-LABI-005] slugs import only the picked labs; slugs without apply, unknown slugs and more than 5 are refused', async () => {
    const before = await labRows();
    const refuse = async (data: unknown, text: string | RegExp) => {
      const res = await admin.request.post(URL, { data });
      expect(res.status(), JSON.stringify(data)).toBe(400);
      expect(JSON.stringify(await res.json())).toMatch(text);
    };
    await refuse({ slugs: [SLUGS[0]] }, 'slugs only go with apply');
    await refuse({ apply: true, slugs: [SLUGS[0], 'no-such-lab-zz'] }, 'Not in the data files: no-such-lab-zz');
    await refuse({ apply: true, slugs: ['a', 'b', 'c', 'd', 'e', 'f'] }, /slugs/);
    await refuse({ apply: true, slugs: [] }, /slugs/);
    expect(await labRows()).toEqual(before);                                          // a refusal writes nothing

    // Pick the second Git lab only. On a database without the Git labs it is made and the first one stays "create"; on QA, where both exist,
    // both are reported as already there and nothing is written.
    const had = new Set(before.map((r) => `${r.kind}:${r.key}`));
    const res = await admin.request.post(URL, { data: { courses: [GIT], apply: true, slugs: [SLUGS[1]] } });
    expect(res.status()).toBe(200);
    const body = (await res.json()).data;
    const [first, second] = SLUGS.map((s) => body.results.find((r: { slug: string }) => r.slug === s));
    if (had.has(`lab_challenge:${SLUGS[1]}`)) expect(second.action).toBe('exists');
    else { expect(second).toMatchObject({ action: 'created', passes: true }); made.push(SLUGS[1]); if (!had.has(`lab_track:${TRACK}`)) madeTrack = true; }
    expect(first.action).toBe(had.has(`lab_challenge:${SLUGS[0]}`) ? 'exists' : 'create');
    expect(body.created).toBe(had.has(`lab_challenge:${SLUGS[1]}`) ? 0 : 1);
  });

  test('[AAPI-LABI-003] applying the Git course makes two DRAFT git challenges in a draft track tied to the course; their imported solutions pass; a second run says exists', async () => {
    const existing = new Set((await labRows()).map((r) => `${r.kind}:${r.key}`));
    const res = await admin.request.post(URL, { data: { courses: [GIT], apply: true } });
    expect(res.status()).toBe(200);
    const body = (await res.json()).data;
    for (const slug of SLUGS) {
      const r = body.results.find((x: { slug: string }) => x.slug === slug);
      if (existing.has(`lab_challenge:${slug}`)) { expect(r.action).toBe('exists'); continue; }
      expect(r, JSON.stringify(r)).toMatchObject({ action: 'created', passes: true, kind: 'git' });
      made.push(slug);
    }
    if (!existing.has(`lab_track:${TRACK}`)) madeTrack = true;
    const rows = await labRows();
    // What this run made is a draft (labs that were already there, such as the ones published on QA, are left as they are).
    expect(rows.filter((r) => made.includes(r.key)).every((r) => r.status === 'draft')).toBe(true);
    const track = (await adminDb().from('content_docs').select('status, doc').eq('kind', 'lab_track').eq('key', TRACK).single()).data!;
    if (madeTrack) expect(track.status).toBe('draft');
    expect(track.doc).toMatchObject({ kind: 'git', courseSlug: GIT });
    const ch = (await adminDb().from('content_docs').select('doc').eq('kind', 'lab_challenge').eq('key', SLUGS[0]).single()).data!;
    expect((ch.doc as any).draft.starter.repo).toMatchObject({ commits: [], initialized: false });
    if (made.includes(SLUGS[0])) expect((ch.doc as any).published ?? null).toBeNull();

    const again = (await (await admin.request.post(URL, { data: { courses: [GIT], apply: true } })).json()).data;
    expect(again.results.filter((r: { kind: string }) => r.kind === 'git').map((r: { action: string }) => r.action)).toEqual(['exists', 'exists']);
    expect(again.created).toBe(0);
  });

  test('[AAPI-LABI-004] the Labs report: counts per challenge, no learner id; the imported drafts are listed with no attempts', async () => {
    const res = await admin.request.get(`${BASE}/reports/labs`);
    expect(res.status()).toBe(200);
    const data = (await res.json()).data;
    for (const r of data.rows) expect(Object.keys(r).sort()).toEqual(['attempts', 'avgHints', 'challenge', 'learners', 'passRate', 'solved', 'status', 'title', 'track']);
    for (const slug of made) expect(data.rows.find((r: { challenge: string }) => r.challenge === slug)).toMatchObject({ status: 'draft', attempts: 0, track: TRACK });
    expect(JSON.stringify(data)).not.toMatch(/user_|@/);
  });
});
