import { test, expect } from '@playwright/test';
import { EMAIL } from '../support/personas';
import { requireSeed } from '../support/guards';
import { sessionFor, type Session } from '../support/api';
import { BASE, cleanupAdminApi, clearWriteLimits } from '../support/adminApi';

// Open Labs slice L1 (SCP-142): the admin API for lab tracks and challenges. Needs SQL step 11a (lab kinds in content_docs) on the QA database.
const T = 'qa-aapi-lab-track';
const T2 = 'qa-aapi-lab-track-git';
const C = 'qa-aapi-lab-add';
const C2 = 'qa-aapi-lab-open2';
const hdr = (v: number) => ({ 'If-Match': String(v) });
const SUM = 'a = int(input())\nb = int(input())\nprint(a + b)\n';
const checks = (hiddenExpected = '42') => [
  { id: 's1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: '2\n3', expected: '5', compare: 'trim' },
  { id: 'h1', name: 'Test 2', visibility: 'hidden', kind: 'stdout', stdin: '40\n2', expected: hiddenExpected, compare: 'trim' },
];
const challenge = (extra: object = {}) => ({
  slug: C, trackSlug: T, title: 'Add two numbers', difficulty: 'easy', statementMd: 'Read two numbers and print their sum.',
  starter: { code: '# your code' }, checks: checks(), solution: { code: SUM }, hints: ['Use int()'], ...extra,
});

test.describe('AAPI labs @regression', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeEach(async () => { test.setTimeout(120_000); requireSeed(); await clearWriteLimits(); });
  let admin: Session;
  test.beforeAll(async ({ browser }) => { admin = await sessionFor(browser, EMAIL.admin); });
  test.afterAll(async () => { await cleanupAdminApi(); await clearWriteLimits(); await admin?.close(); });
  const get = async (p: string) => (await (await admin.request.get(`${BASE}${p}`)).json()).data;

  test('[AAPI-LAB-001] a visitor is refused on the labs routes (401)', async ({ request }) => {
    for (const [method, path] of [['get', '/labs/tracks'], ['post', '/labs/tracks'], ['get', '/labs/challenges'], ['post', '/labs/challenges'], [`post`, `/labs/challenges/${C}/verify`]] as const) {
      expect((await request[method](`${BASE}${path}`)).status(), `${method} ${path}`).toBe(401);
    }
  });

  test('[AAPI-LAB-002] a track is created as a draft; bad input, a duplicate and a wrong kind are refused', async () => {
    const res = await admin.request.post(`${BASE}/labs/tracks`, { data: { slug: T, kind: 'python', title: 'QA Python track', description: 'created by tests' } });
    expect(res.status()).toBe(201);
    expect((await res.json()).data).toMatchObject({ slug: T, kind: 'python', status: 'draft', version: 1, order: 0 });
    expect((await admin.request.post(`${BASE}/labs/tracks`, { data: { slug: T, kind: 'python', title: 'again' } })).status()).toBe(409);
    expect((await admin.request.post(`${BASE}/labs/tracks`, { data: { slug: 'qa-aapi-lab-x', kind: 'sql', title: 'x' } })).status()).toBe(400);
    expect((await admin.request.post(`${BASE}/labs/tracks`, { data: { slug: 'Bad Slug', kind: 'git', title: 'x' } })).status()).toBe(400);
    expect((await admin.request.post(`${BASE}/labs/tracks`, { data: { slug: T2, kind: 'git', title: 'QA Git track' } })).status()).toBe(201);
  });

  test('[AAPI-LAB-003] a track update needs the version: none is 428, a stale one is 409, the kind cannot change', async () => {
    expect((await admin.request.patch(`${BASE}/labs/tracks/${T}`, { data: { title: 'x' } })).status()).toBe(428);
    const ok = await admin.request.patch(`${BASE}/labs/tracks/${T}`, { headers: hdr(1), data: { title: 'QA Python track 2' } });
    expect(ok.status()).toBe(200);
    expect((await ok.json()).data).toMatchObject({ title: 'QA Python track 2', version: 2 });
    expect((await admin.request.patch(`${BASE}/labs/tracks/${T}`, { headers: hdr(1), data: { title: 'stale' } })).status()).toBe(409);
    expect((await admin.request.patch(`${BASE}/labs/tracks/${T}`, { headers: hdr(2), data: { kind: 'git' } })).status()).toBe(400);
    expect((await admin.request.patch(`${BASE}/labs/tracks/${T}`, { headers: hdr(2), data: {} })).status()).toBe(400);
  });

  test('[AAPI-LAB-004] a challenge needs an existing track, takes its kind from it and refuses checks of another kind', async () => {
    expect((await admin.request.post(`${BASE}/labs/challenges`, { data: challenge({ trackSlug: 'qa-aapi-lab-nope' }) })).status()).toBe(404);
    const git = { id: 'g', name: 'On main', visibility: 'sample', kind: 'git-state', rule: { type: 'head-on', branch: 'main' } };
    const wrong = await admin.request.post(`${BASE}/labs/challenges`, { data: challenge({ checks: [git] }) });
    expect(wrong.status()).toBe(400);
    expect((await wrong.json()).error.fields.checks).toContain('cannot use');
    expect((await admin.request.post(`${BASE}/labs/challenges`, { data: challenge({ checks: [checks()[1]] }) })).status()).toBe(400);   // no sample check
    expect((await admin.request.post(`${BASE}/labs/challenges`, { data: challenge({ kind: 'git' }) })).status()).toBe(400);              // kind is not a field
    const res = await admin.request.post(`${BASE}/labs/challenges`, { data: challenge() });
    expect(res.status()).toBe(201);
    const d = (await res.json()).data;
    expect(d).toMatchObject({ slug: C, status: 'draft', version: 1, kind: 'python', trackSlug: T, published: null, hasUnpublishedChanges: true });
    expect(d.draft).toMatchObject({ points: 10, order: 0, open: false, tags: [] });
    expect((await admin.request.post(`${BASE}/labs/challenges`, { data: challenge() })).status()).toBe(409);
  });

  test('[AAPI-LAB-005] verify runs the draft solution against every check and shows each result; a wrong solution shows which checks fail', async () => {
    const ok = await (await admin.request.post(`${BASE}/labs/challenges/${C}/verify`)).json();
    expect(ok.data).toMatchObject({ passed: 2, total: 2, allPassed: true });
    expect(ok.data.results.map((r: { id: string }) => r.id)).toEqual(['s1', 'h1']);
    const v = (await get(`/labs/challenges/${C}`)).version;
    expect((await admin.request.patch(`${BASE}/labs/challenges/${C}`, { headers: hdr(v), data: { solution: { code: 'print(0)\n' } } })).status()).toBe(200);
    const bad = await (await admin.request.post(`${BASE}/labs/challenges/${C}/verify`)).json();
    expect(bad.data).toMatchObject({ passed: 0, total: 2, allPassed: false });
    expect(bad.data.results[0].actual.trim()).toBe('0');
  });

  // Publish always publishes; the solution's result is kept as publishCheck (docs/architecture/labs-publish-with-failing-tests.md).
  test('[AAPI-LAB-006] publish goes through while the solution fails its own checks, and records which ones fail', async () => {
    const res = await admin.request.post(`${BASE}/labs/challenges/${C}/publish`);
    expect(res.status()).toBe(200);
    const live = (await res.json()).data;
    expect(live).toMatchObject({ status: 'published', hasUnpublishedChanges: false, publishCheck: { passed: 0, total: 2, failing: ['Sample 1', 'Test 2'] } });
    expect(live.published).toBeTruthy();
    expect(await get(`/labs/challenges/${C}`)).toMatchObject({ status: 'published', publishCheck: { passed: 0, total: 2 } });
  });

  test('[AAPI-LAB-007] publish copies the draft; later edits change only the draft until the next publish; discard goes back', async () => {
    const v = (await get(`/labs/challenges/${C}`)).version;
    await admin.request.patch(`${BASE}/labs/challenges/${C}`, { headers: hdr(v), data: { solution: { code: SUM } } });
    const pub = await admin.request.post(`${BASE}/labs/challenges/${C}/publish`);
    expect(pub.status()).toBe(200);
    const live = (await pub.json()).data;
    expect(live).toMatchObject({ status: 'published', hasUnpublishedChanges: false, publishCheck: { passed: 2, total: 2, failing: [] } });
    expect(live.published.title).toBe('Add two numbers');
    expect(live.publishedAt).toBeTruthy();
    const edit = await admin.request.patch(`${BASE}/labs/challenges/${C}`, { headers: hdr(live.version), data: { title: 'Sum of two' } });
    const e = (await edit.json()).data;
    expect(e).toMatchObject({ title: 'Sum of two', hasUnpublishedChanges: true });
    expect(e.published.title).toBe('Add two numbers');
    expect((await admin.request.post(`${BASE}/labs/challenges/${C}/discard`)).status()).toBe(428);
    const back = await admin.request.post(`${BASE}/labs/challenges/${C}/discard`, { headers: hdr(e.version) });
    expect((await back.json()).data).toMatchObject({ title: 'Add two numbers', hasUnpublishedChanges: false });
    expect((await admin.request.post(`${BASE}/labs/challenges/${C}/discard`, { headers: hdr((await get(`/labs/challenges/${C}`)).version) })).status()).toBe(422);
  });

  test('[AAPI-LAB-008] only one published challenge per track can be open to everyone', async () => {
    const v = (await get(`/labs/challenges/${C}`)).version;
    expect((await admin.request.patch(`${BASE}/labs/challenges/${C}`, { headers: hdr(v), data: { open: true } })).status()).toBe(200);
    expect((await admin.request.post(`${BASE}/labs/challenges/${C}/publish`)).status()).toBe(200);
    await admin.request.post(`${BASE}/labs/challenges`, { data: challenge({ slug: C2, open: true }) });   // an open DRAFT is allowed
    const second = await admin.request.post(`${BASE}/labs/challenges/${C2}/publish`);
    expect(second.status()).toBe(422);
    expect((await second.json()).error.message).toContain(`"${C}"`);
    const v2 = (await get(`/labs/challenges/${C2}`)).version;
    await admin.request.patch(`${BASE}/labs/challenges/${C2}`, { headers: hdr(v2), data: { open: false } });
    expect((await admin.request.post(`${BASE}/labs/challenges/${C2}/publish`)).status()).toBe(200);
  });

  test('[AAPI-LAB-009] a git challenge: verify replays the solution in the simulator (L4); a solution that fails its own tests is published with the failure recorded', async () => {
    const git = {
      slug: 'qa-aapi-lab-git1', trackSlug: T2, title: 'Create a branch', difficulty: 'easy', statementMd: 'Create a branch called dev.',
      starter: { repo: { commits: [{ id: 'c1', message: 'init', parents: [] }], branches: { main: 'c1' }, head: { branch: 'main' }, files: {} } },
      checks: [{ id: 'g1', name: 'dev exists', visibility: 'sample', kind: 'git-state', rule: { type: 'branch-exists', name: 'dev' } }], solution: { commands: ['git branch dev'] },
    };
    expect((await admin.request.post(`${BASE}/labs/challenges`, { data: git })).status()).toBe(201);
    const v = await admin.request.post(`${BASE}/labs/challenges/qa-aapi-lab-git1/verify`);
    expect(v.status()).toBe(200);
    expect((await v.json()).data).toMatchObject({ passed: 1, total: 1, allPassed: true });
    expect((await admin.request.post(`${BASE}/labs/challenges`, { data: { ...git, slug: 'qa-aapi-lab-git3', solution: { commands: ['git branch other'] } } })).status()).toBe(201);
    const bad = await admin.request.post(`${BASE}/labs/challenges/qa-aapi-lab-git3/verify`);
    expect((await bad.json()).data.results[0]).toMatchObject({ pass: false, actual: 'branch dev does not exist' });
    const published = await admin.request.post(`${BASE}/labs/challenges/qa-aapi-lab-git3/publish`);
    expect(published.status()).toBe(200);
    expect((await published.json()).data.publishCheck).toMatchObject({ passed: 0, total: 1, failing: ['dev exists'] });
    expect((await admin.request.post(`${BASE}/labs/challenges`, { data: { ...git, slug: 'qa-aapi-lab-git2', starter: { repo: { ...git.starter.repo, head: { branch: 'dev' } } } } })).status()).toBe(400);
  });

  test('[AAPI-LAB-010] delete rules: a published challenge is archived first; a track with challenges cannot be deleted; the list filters by track', async () => {
    expect((await admin.request.delete(`${BASE}/labs/challenges/${C}`)).status()).toBe(422);
    const list = await get(`/labs/challenges?trackSlug=${T}`);
    expect(list.items.map((i: { slug: string }) => i.slug).sort()).toEqual([C, C2]);
    expect((await get(`/labs/challenges?trackSlug=${T2}`)).items).toHaveLength(2);
    expect((await admin.request.delete(`${BASE}/labs/tracks/${T}`)).status()).toBe(422);
    for (const s of [C, C2]) {
      expect((await admin.request.post(`${BASE}/labs/challenges/${s}/archive`)).status()).toBe(200);
      expect((await admin.request.delete(`${BASE}/labs/challenges/${s}`)).status()).toBe(200);
    }
    expect((await admin.request.delete(`${BASE}/labs/challenges/qa-aapi-lab-git1`)).status()).toBe(200);
    expect((await admin.request.post(`${BASE}/labs/challenges/qa-aapi-lab-git3/archive`)).status()).toBe(200);
    expect((await admin.request.post(`${BASE}/labs/challenges/qa-aapi-lab-git3/publish`)).status()).toBe(422);   // archived: still refused
    expect((await admin.request.delete(`${BASE}/labs/challenges/qa-aapi-lab-git3`)).status()).toBe(200);
    expect((await admin.request.post(`${BASE}/labs/tracks/${T}/publish`)).status()).toBe(200);
    expect((await admin.request.delete(`${BASE}/labs/tracks/${T}`)).status()).toBe(422);   // published
    await admin.request.post(`${BASE}/labs/tracks/${T}/archive`);
    expect((await admin.request.delete(`${BASE}/labs/tracks/${T}`)).status()).toBe(200);
    expect((await admin.request.delete(`${BASE}/labs/tracks/${T2}`)).status()).toBe(200);
  });

  test('[AAPI-LAB-011] every labs write is audited without the solution text', async () => {
    const audit = await get(`/audit?resource=lab_challenge&resourceId=${C}&limit=50`);
    const actions = audit.items.map((a: { action: string }) => a.action);
    for (const a of ['create', 'update', 'publish', 'discard', 'archive', 'delete']) expect(actions, a).toContain(a);
    expect(JSON.stringify(audit)).not.toContain('print(a + b)');
  });

  test('[AAPI-LAB-012] a linux challenge: verify replays the solution in the Linux simulator (L5); a starting folder outside the tree is refused', async () => {
    const TL = 'qa-aapi-lab-track-linux';
    expect((await admin.request.post(`${BASE}/labs/tracks`, { data: { slug: TL, kind: 'linux', title: 'QA Linux track' } })).status()).toBe(201);
    const linux = {
      slug: 'qa-aapi-lab-linux1', trackSlug: TL, title: 'Make a folder', difficulty: 'easy', statementMd: 'Create a folder projects with a private notes file.',
      starter: { tree: { dir: { home: { dir: { learner: { dir: {} } } } } }, cwd: '/home/learner' },
      checks: [
        { id: 'f1', name: 'projects exists', visibility: 'sample', kind: 'fs-state', rule: { type: 'is-dir', path: '/home/learner/projects' } },
        { id: 'f2', name: 'notes private', visibility: 'hidden', kind: 'fs-state', rule: { type: 'mode', path: '/home/learner/projects/notes.txt', mode: '600' } },
      ],
      solution: { commands: ['mkdir projects', 'touch projects/notes.txt', 'chmod 600 projects/notes.txt'] },
    };
    expect((await admin.request.post(`${BASE}/labs/challenges`, { data: linux })).status()).toBe(201);
    const v = await admin.request.post(`${BASE}/labs/challenges/qa-aapi-lab-linux1/verify`);
    expect(v.status()).toBe(200);
    expect((await v.json()).data).toMatchObject({ passed: 2, total: 2, allPassed: true });
    const v1 = (await get('/labs/challenges/qa-aapi-lab-linux1')).version;
    await admin.request.patch(`${BASE}/labs/challenges/qa-aapi-lab-linux1`, { headers: hdr(v1), data: { solution: { commands: ['mkdir projects'] } } });
    const bad = (await (await admin.request.post(`${BASE}/labs/challenges/qa-aapi-lab-linux1/verify`)).json()).data;
    expect(bad).toMatchObject({ passed: 1, total: 2, allPassed: false });
    const pub = await admin.request.post(`${BASE}/labs/challenges/qa-aapi-lab-linux1/publish`);
    expect(pub.status()).toBe(200);
    expect((await pub.json()).data.publishCheck).toMatchObject({ passed: 1, total: 2, failing: ['notes private'] });
    expect((await admin.request.post(`${BASE}/labs/challenges/qa-aapi-lab-linux1/archive`)).status()).toBe(200);
    expect((await admin.request.post(`${BASE}/labs/challenges`, { data: { ...linux, slug: 'qa-aapi-lab-linux2', starter: { ...linux.starter, cwd: '/home/nobody' } } })).status()).toBe(400);
    expect((await admin.request.delete(`${BASE}/labs/challenges/qa-aapi-lab-linux1`)).status()).toBe(200);
    expect((await admin.request.delete(`${BASE}/labs/tracks/${TL}`)).status()).toBe(200);
  });
});

