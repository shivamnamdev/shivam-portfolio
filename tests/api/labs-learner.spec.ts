import { test, expect } from '@playwright/test';
import { EMAIL } from '../support/personas';
import { requireSeed } from '../support/guards';
import { sessionFor, type Session } from '../support/api';
import { adminDb } from '../support/db';
import { clerkUserId } from '../support/clerk';

// Open Labs slice L3 (SCP-142): the learner labs API. Needs SQL steps 11a (lab kinds in content_docs) and 11b (lab_attempts) on the QA database;
// the solution unlocks (LABL-API-011, docs/architecture/labs-open-and-solution-points.md) also need step 12 (lab_solution_unlocks) and skip without it.
// Every published challenge is open to everyone; the stored `open` flag is ignored (OPEN keeps it true, the others false, to prove it).
// The track and challenges are written straight into content_docs (published), so this spec does not depend on the admin API.
const T = 'qa-aapi-labl-track';
const OPEN = 'qa-aapi-labl-open';
const LOCKED = 'qa-aapi-labl-locked';    // stored open: false, yet open to guests
const THIRD = 'qa-aapi-labl-third';
const FOURTH = 'qa-aapi-labl-fourth';
const T2 = 'qa-aapi-labl-track2';
const OTHER = 'qa-aapi-labl-other';   // in T2: its own 2 free solutions
const DRAFT = 'qa-aapi-labl-draft';
const HIDDEN = 'HIDDEN-EXPECTED-42';
// A call test runs the program first with no input (lib/labs/pythonGrader.ts), so a solution that also has call tests must not fail on an empty stdin.
const SOLUTION = 'try:\n    a = int(input())\n    b = int(input())\n    print(a + b)\nexcept EOFError:\n    pass\n';
const body = (title: string, open: boolean, order: number) => ({
  title, difficulty: 'easy', tags: [], points: 10, order, open, statementMd: 'Read two numbers and print their sum.', starter: { code: '# your code' },
  checks: [
    { id: 's1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: '2\n3', expected: '5', compare: 'trim' },
    { id: 'h1', name: 'Hidden 1', visibility: 'hidden', kind: 'stdout', stdin: '40\n2', expected: '42', compare: 'trim' },
    { id: 'h2', name: 'Hidden 2', visibility: 'hidden', kind: 'call', setup: `MARK = "${HIDDEN}"`, call: '1 + 1', expected: '2' },
  ],
  hints: ['FIRST-HINT-TEXT', 'SECOND-HINT-TEXT'], solution: { code: SOLUTION, explanationMd: 'SOLUTION-EXPLANATION' },
});
const doc = (slug: string, title: string, open: boolean, order: number, status = 'published', trackSlug = T) => ({
  kind: 'lab_challenge', key: slug, status, created_by: 'qa', updated_by: 'qa',
  doc: { title, trackSlug, kind: 'python', draft: body(title, open, order), published: status === 'published' ? body(title, open, order) : null, publishedAt: null },
});
const cleanup = async () => {
  const db = adminDb();
  await db.from('lab_attempts').delete().like('challenge_slug', 'qa-aapi-labl-%');
  await db.from('lab_solution_unlocks').delete().like('challenge_slug', 'qa-aapi-labl-%');   // an error while SQL step 12 is not run is fine
  await db.from('content_docs').delete().like('key', 'qa-aapi-labl-%');
  await db.from('rate_limits').delete().like('key', 'lab-submit%');
};

test.describe('Learner labs API (L3) @regression', () => {
  test.describe.configure({ mode: 'serial' });
  let learner: Session;
  test.beforeAll(async ({ browser }) => {
    requireSeed();
    await cleanup();
    const db = adminDb();
    const t = await db.from('content_docs').insert([
      { kind: 'lab_track', key: T, status: 'published', created_by: 'qa', updated_by: 'qa', doc: { title: 'QA learner track', kind: 'python', description: 'tests', order: 999 } },
      { kind: 'lab_track', key: T2, status: 'published', created_by: 'qa', updated_by: 'qa', doc: { title: 'QA learner track 2', kind: 'python', description: 'tests', order: 999 } },
    ]);
    expect(t.error).toBeNull();
    const c = await db.from('content_docs').insert([
      doc(OPEN, 'QA open', true, 1), doc(LOCKED, 'QA locked', false, 2), doc(DRAFT, 'QA draft', false, 3, 'draft'),
      doc(THIRD, 'QA third', false, 4), doc(FOURTH, 'QA fourth', false, 5), doc(OTHER, 'QA other', false, 1, 'published', T2),
    ]);
    expect(c.error).toBeNull();
    learner = await sessionFor(browser, EMAIL.edu);
  });
  test.beforeEach(() => { test.setTimeout(120_000); requireSeed(); });
  test.afterAll(async () => { await cleanup(); await learner?.close(); });

  test('[LABL-API-001] anyone gets the list: published challenges only, no tests, hints or solution in it', async ({ request }) => {
    const res = await request.get('/api/labs/tracks');
    expect(res.status()).toBe(200);
    const j = await res.json();
    const track = j.data.find((t: any) => t.slug === T);
    expect(track.challenges.map((c: any) => c.slug)).toEqual([OPEN, LOCKED, THIRD, FOURTH]);
    for (const c of track.challenges) expect('open' in c, c.slug).toBe(false);
    const text = JSON.stringify(track);
    for (const secret of [HIDDEN, 'FIRST-HINT-TEXT', 'print(a + b)', 'SOLUTION-EXPLANATION', '"42"']) expect(text, secret).not.toContain(secret);
    expect(res.headers()['cache-control']).toContain('no-store');
  });

  test('[LABL-API-002] a guest opens any challenge: samples only, never hidden data, hint text or the solution', async ({ request }) => {
    const res = await request.get(`/api/labs/challenges/${OPEN}`);
    expect(res.status()).toBe(200);
    const d = (await res.json()).data;
    expect(d.solutionAccess).toEqual({ state: 'signed-out' });
    expect('open' in d).toBe(false);
    expect(d.samples.map((s: any) => s.id)).toEqual(['s1']);
    expect(d.tests.map((s: any) => s.id)).toEqual(['s1', 'h1', 'h2']);
    expect(d.hintCount).toBe(2);
    const text = JSON.stringify(d);
    for (const secret of [HIDDEN, 'FIRST-HINT-TEXT', 'print(a + b)', 'SOLUTION-EXPLANATION', '"40\\n2"']) expect(text, secret).not.toContain(secret);
  });

  test('[LABL-API-003] a guest opens a challenge stored as not open, its hints and its Submit; the solution needs sign-in; drafts and unknown slugs are 404', async ({ request }) => {
    const page = await request.get(`/api/labs/challenges/${LOCKED}`);
    expect(page.status()).toBe(200);
    expect((await page.json()).data).toMatchObject({ slug: LOCKED, title: 'QA locked', solutionAccess: { state: 'signed-out' } });
    expect(JSON.stringify(await page.json())).not.toContain('FIRST-HINT-TEXT');
    expect((await request.get(`/api/labs/hint/${LOCKED}/1`)).status()).toBe(200);
    const sub = await request.post(`/api/labs/challenges/${LOCKED}/submit`, { data: { code: SOLUTION } });
    expect(sub.status()).toBe(200);
    expect((await sub.json()).data).toMatchObject({ passed: 3, total: 3, saved: false });
    expect('solutionAccess' in (await sub.json()).data).toBe(false);
    for (const p of [`/api/labs/challenges/${DRAFT}`, '/api/labs/challenges/qa-aapi-labl-none', '/api/labs/challenges/Bad%20Slug']) expect((await request.get(p)).status(), p).toBe(404);
    expect((await request.get(`/api/labs/solution/${OPEN}`)).status()).toBe(401);
    expect((await request.post(`/api/labs/solution/${OPEN}/unlock`)).status()).toBe(401);
    expect((await request.get('/api/labs/my-progress')).status()).toBe(401);
  });

  test('[LABL-API-004] hints are served one at a time; out of range is 404', async ({ request }) => {
    const h1 = await request.get(`/api/labs/hint/${OPEN}/1`);
    expect((await h1.json()).data).toEqual({ n: 1, text: 'FIRST-HINT-TEXT', of: 2 });
    expect(JSON.stringify(await h1.json())).not.toContain('SECOND-HINT-TEXT');
    for (const n of ['0', '3', 'x', '999']) expect((await request.get(`/api/labs/hint/${OPEN}/${n}`)).status(), n).toBe(404);
  });

  test('[LABL-API-005] a guest Submit is graded on the server against every test and not saved', async ({ request }) => {
    const res = await request.post(`/api/labs/challenges/${OPEN}/submit`, { data: { code: SOLUTION } });
    expect(res.status()).toBe(200);
    const d = (await res.json()).data;
    expect(d).toMatchObject({ passed: 3, total: 3, score: 10, allPassed: true, saved: false });
    expect(d.results.find((r: any) => r.id === 'h1')).toEqual({ id: 'h1', name: 'Hidden 1', visibility: 'hidden', pass: true });   // no expected, no actual
    const wrong = (await (await request.post(`/api/labs/challenges/${OPEN}/submit`, { data: { code: 'print(5)' } })).json()).data;
    expect(wrong).toMatchObject({ passed: 2, total: 3, allPassed: false, saved: false });   // sample and the call test pass, the hidden sum fails
    expect(JSON.stringify(wrong)).not.toContain('"42"');
    const { count } = await adminDb().from('lab_attempts').select('id', { count: 'exact', head: true }).eq('challenge_slug', OPEN);
    expect(count).toBe(0);
  });

  test('[LABL-API-006] a bad Submit body is 400', async ({ request }) => {
    for (const data of [{}, { code: '' }, { code: 5 }, { code: 'x'.repeat(20_001) }, { code: 'x', claim: 'yes' }, { code: 'x', hintsUsed: -1 }]) {
      expect((await request.post(`/api/labs/challenges/${OPEN}/submit`, { data })).status(), JSON.stringify(data).slice(0, 40)).toBe(400);
    }
  });

  test('[LABL-API-007] a signed-in learner: Submit is saved, the solution is refused until opened, progress shows the best score; a claim is re-graded', async () => {
    const before = await learner.request.get(`/api/labs/solution/${LOCKED}`);
    expect(before.status()).toBe(403);   // before any submission
    expect((await before.json()).access.state).toMatch(/^(submit-first|unavailable)$/);
    expect((await learner.request.post(`/api/labs/solution/${LOCKED}/unlock`)).status()).toBe(403);   // submit first, nothing spent
    const first = (await (await learner.request.post(`/api/labs/challenges/${LOCKED}/submit`, { data: { code: 'print(5)', hintsUsed: 1, durationMs: 1234 } })).json()).data;
    expect(first).toMatchObject({ passed: 2, total: 3, score: 6, saved: true });
    expect(first.solutionAccess.state).toMatch(/^(free|unavailable)$/);
    const sol = await learner.request.get(`/api/labs/solution/${LOCKED}`);
    expect(sol.status()).toBe(403);   // a submission alone does not open it: POST .../unlock does
    expect(JSON.stringify(await sol.json())).not.toContain('print(a + b)');
    // a claim whose code is wrong is graded as wrong: the server never trusts the result the browser kept
    const claim = (await (await learner.request.post(`/api/labs/challenges/${OPEN}/submit`, { data: { code: 'print(0)', claim: true } })).json()).data;
    expect(claim).toMatchObject({ allPassed: false, saved: true, claimed: true });
    await learner.request.post(`/api/labs/challenges/${LOCKED}/submit`, { data: { code: SOLUTION } });
    const progress = (await (await learner.request.get('/api/labs/my-progress')).json()).data;
    expect(progress[LOCKED]).toEqual({ best: 10, solved: true, attempts: 2 });
    expect(progress[OPEN]).toMatchObject({ solved: false, attempts: 1 });
    const page = (await (await learner.request.get(`/api/labs/challenges/${LOCKED}`)).json()).data;
    expect(page.history).toHaveLength(2);
    expect(page.history[0]).toMatchObject({ passed: 3, total: 3, score: 10 });
    const { data: rows } = await adminDb().from('lab_attempts').select('challenge_version, hints_used, duration_ms, submitted').eq('challenge_slug', LOCKED).order('created_at');
    expect(rows![0]).toMatchObject({ challenge_version: 1, hints_used: 1, duration_ms: 1234, submitted: 'print(5)' });
  });

  test('[LABL-API-008] guest grading is rate limited per address', async ({ request }) => {
    await adminDb().from('rate_limits').delete().like('key', 'lab-submit%');
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await request.post(`/api/labs/challenges/${OPEN}/submit`, { data: { code: 'print(5)' } })).status());
    expect(statuses.slice(0, 3)).toEqual([200, 200, 200]);
    expect(statuses[3]).toBe(429);
  });

  test('[LABL-API-009] a git challenge: the command log is replayed on the server; code is refused; hidden rules stay hidden', async ({ request }) => {
    const db = adminDb();
    await db.from('rate_limits').delete().like('key', 'lab-submit%');
    const repo = { commits: [{ id: 'c1', message: 'init', parents: [] }], branches: { main: 'c1' }, head: { branch: 'main' }, files: { 'README.md': 'x\n' } };
    const gitBody = {
      title: 'QA git', difficulty: 'easy', tags: [], points: 10, order: 1, open: true, statementMd: 'Make a branch dev and merge it.', starter: { repo },
      checks: [
        { id: 's1', name: 'dev exists', visibility: 'sample', kind: 'git-state', rule: { type: 'branch-exists', name: 'dev' } },
        { id: 'h1', name: 'Hidden merge', visibility: 'hidden', kind: 'used-command', command: 'git-merge', mustUse: true },
      ],
      hints: [], solution: { commands: ['git branch dev', 'git merge dev'] },
    };
    expect((await db.from('content_docs').insert([
      { kind: 'lab_track', key: 'qa-aapi-labl-gtrack', status: 'published', created_by: 'qa', updated_by: 'qa', doc: { title: 'QA git track', kind: 'git', description: '', order: 998 } },
      { kind: 'lab_challenge', key: 'qa-aapi-labl-git', status: 'published', created_by: 'qa', updated_by: 'qa', doc: { title: 'QA git', trackSlug: 'qa-aapi-labl-gtrack', kind: 'git', draft: gitBody, published: gitBody, publishedAt: null } },
    ])).error).toBeNull();
    const list = (await (await request.get('/api/labs/tracks')).json()).data;
    expect(list.find((t: any) => t.slug === 'qa-aapi-labl-gtrack')?.kind).toBe('git');
    const page = (await (await request.get('/api/labs/challenges/qa-aapi-labl-git')).json()).data;
    expect(page.samples.map((x: any) => x.id)).toEqual(['s1']);
    expect(JSON.stringify(page)).not.toContain('git-merge');
    const half = (await (await request.post('/api/labs/challenges/qa-aapi-labl-git/submit', { data: { commands: ['git switch -c dev'] } })).json()).data;
    expect(half).toMatchObject({ passed: 1, total: 2, allPassed: false, saved: false });
    expect(half.results[1]).toEqual({ id: 'h1', name: 'Hidden merge', visibility: 'hidden', pass: false });
    const full = (await (await request.post('/api/labs/challenges/qa-aapi-labl-git/submit', { data: { commands: ['git branch dev', 'git merge dev'] } })).json()).data;
    expect(full).toMatchObject({ passed: 2, total: 2, allPassed: true });
    expect((await request.post('/api/labs/challenges/qa-aapi-labl-git/submit', { data: { code: 'print(1)' } })).status()).toBe(400);
    expect((await request.post(`/api/labs/challenges/${OPEN}/submit`, { data: { commands: ['ls'] } })).status()).toBe(400);   // a python challenge takes code
  });

  test('[LABL-API-010] a linux challenge: the command log is replayed on the server from the starting files; code is refused; hidden rules stay hidden', async ({ request }) => {
    const db = adminDb();
    await db.from('rate_limits').delete().like('key', 'lab-submit%');
    const tree = { dir: { home: { dir: { learner: { dir: { 'app.log': { file: 'ok\nERROR a\n' } } } } } } };
    const linuxBody = {
      title: 'QA linux', difficulty: 'easy', tags: [], points: 10, order: 1, open: true, statementMd: 'Keep the errors in errors.txt, readable only by you.', starter: { tree, cwd: '/home/learner' },
      checks: [
        { id: 's1', name: 'errors.txt exists', visibility: 'sample', kind: 'fs-state', rule: { type: 'exists', path: '/home/learner/errors.txt' } },
        { id: 'h1', name: 'Hidden mode', visibility: 'hidden', kind: 'fs-state', rule: { type: 'mode', path: '/home/learner/errors.txt', mode: '600' } },
      ],
      hints: [], solution: { commands: ['grep ERROR app.log > errors.txt', 'chmod 600 errors.txt'] },
    };
    expect((await db.from('content_docs').insert([
      { kind: 'lab_track', key: 'qa-aapi-labl-ltrack', status: 'published', created_by: 'qa', updated_by: 'qa', doc: { title: 'QA linux track', kind: 'linux', description: '', order: 997 } },
      { kind: 'lab_challenge', key: 'qa-aapi-labl-linux', status: 'published', created_by: 'qa', updated_by: 'qa', doc: { title: 'QA linux', trackSlug: 'qa-aapi-labl-ltrack', kind: 'linux', draft: linuxBody, published: linuxBody, publishedAt: null } },
    ])).error).toBeNull();
    const list = (await (await request.get('/api/labs/tracks')).json()).data;
    expect(list.find((t: any) => t.slug === 'qa-aapi-labl-ltrack')?.kind).toBe('linux');
    const page = (await (await request.get('/api/labs/challenges/qa-aapi-labl-linux')).json()).data;
    expect(page.samples.map((x: any) => x.id)).toEqual(['s1']);
    expect(page.starter).toEqual({ tree, cwd: '/home/learner' });
    expect(JSON.stringify(page)).not.toContain('600');
    const half = (await (await request.post('/api/labs/challenges/qa-aapi-labl-linux/submit', { data: { commands: ['touch errors.txt'] } })).json()).data;
    expect(half).toMatchObject({ passed: 1, total: 2, allPassed: false, saved: false });
    expect(half.results[1]).toEqual({ id: 'h1', name: 'Hidden mode', visibility: 'hidden', pass: false });
    const full = (await (await request.post('/api/labs/challenges/qa-aapi-labl-linux/submit', { data: { commands: linuxBody.solution.commands } })).json()).data;
    expect(full).toMatchObject({ passed: 2, total: 2, allPassed: true });
    expect((await request.post('/api/labs/challenges/qa-aapi-labl-linux/submit', { data: { code: 'print(1)' } })).status()).toBe(400);
  });

  test('[LABL-API-011] solutions: 2 free per track, then 30 points; never twice; two parallel buys never overspend; another track has its own 2', async () => {
    const db = adminDb();
    const probe = await db.from('lab_solution_unlocks').select('user_id').limit(1);
    test.skip(!!probe.error, 'needs SQL step 12 (docs/testing/sql/step12-lab-solution-unlocks.sql) on the QA database');
    await db.from('rate_limits').delete().like('key', 'lab-submit%');
    const api = learner.request;
    const userId = await clerkUserId(EMAIL.edu);
    const access = async (slug: string) => (await (await api.get(`/api/labs/challenges/${slug}`)).json()).data.solutionAccess;
    const unlock = async (slug: string) => { const r = await api.post(`/api/labs/solution/${slug}/unlock`); return { status: r.status(), body: await r.json() }; };

    // LOCKED and OPEN were submitted in LABL-API-007: the track's 2 free ones
    expect(await access(LOCKED)).toEqual({ state: 'free', freeLeft: 2 });
    const a = await unlock(LOCKED);
    expect(a.status).toBe(200);
    expect(a.body.data).toEqual({ cost: 0, already: false, solution: { code: SOLUTION, explanationMd: 'SOLUTION-EXPLANATION' } });
    expect((await (await api.get(`/api/labs/solution/${LOCKED}`)).json()).data).toEqual({ code: SOLUTION, explanationMd: 'SOLUTION-EXPLANATION' });
    expect((await unlock(LOCKED)).body.data).toMatchObject({ cost: 0, already: true });          // a repeat open is free and uses nothing
    expect(await access(OPEN)).toEqual({ state: 'free', freeLeft: 1 });
    expect((await unlock(OPEN)).body.data).toMatchObject({ cost: 0, already: false });
    expect(await access(LOCKED)).toEqual({ state: 'unlocked' });

    // the third and fourth cost 30: set the balance to exactly 30 (course XP and other lab scores of this persona vary)
    for (const slug of [THIRD, FOURTH]) expect((await api.post(`/api/labs/challenges/${slug}/submit`, { data: { code: 'print(5)' } })).status()).toBe(200);
    const b0 = (await access(THIRD)).balance as number;
    if (b0 > 30) expect((await db.from('lab_solution_unlocks').insert([{ user_id: userId, challenge_slug: 'qa-aapi-labl-spent', track_slug: 'qa-aapi-labl-x', cost: b0 - 30 }])).error).toBeNull();
    if (b0 < 30) expect((await db.from('lab_attempts').insert([{ user_id: userId, challenge_slug: 'qa-aapi-labl-earn', track_slug: 'qa-aapi-labl-x', challenge_version: 1, submitted: 'x', passed: 1, total: 1, score: 30 - b0 }])).error).toBeNull();
    expect(await access(THIRD)).toEqual({ state: 'buy', price: 30, balance: 30 });

    const [x, y] = await Promise.all([unlock(THIRD), unlock(FOURTH)]);   // only one of the two can be paid
    expect([x.status, y.status].sort()).toEqual([200, 403]);
    const won = x.status === 200 ? x : y;
    const lost = x.status === 200 ? y : x;
    expect(won.body.data).toMatchObject({ cost: 30, already: false });
    expect(lost.body.access).toEqual({ state: 'short', price: 30, balance: 0 });
    expect(lost.body.error).toContain('You need 30 points, you have 0.');
    const wonSlug = x.status === 200 ? THIRD : FOURTH;
    expect((await unlock(wonSlug)).body.data).toMatchObject({ cost: 30, already: true });     // never paid twice
    const { data: rows } = await db.from('lab_solution_unlocks').select('challenge_slug, cost').eq('user_id', userId).like('challenge_slug', 'qa-aapi-labl-%').neq('challenge_slug', 'qa-aapi-labl-spent');
    expect(rows!.map((r) => r.cost).sort((p, q) => p - q)).toEqual([0, 0, 30]);

    // another track has its own 2 free solutions, even at 0 points
    expect(await access(OTHER)).toEqual({ state: 'submit-first' });
    expect((await api.post(`/api/labs/challenges/${OTHER}/submit`, { data: { code: 'print(5)' } })).status()).toBe(200);
    expect(await access(OTHER)).toEqual({ state: 'free', freeLeft: 2 });
    expect((await unlock(OTHER)).body.data).toMatchObject({ cost: 0 });
  });
});
