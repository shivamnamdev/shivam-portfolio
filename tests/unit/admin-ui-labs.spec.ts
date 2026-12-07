import { test, expect } from '@playwright/test';
import {
  challengeChanges, challengeProblems, challengeToForm, emptyCheckRow, emptyTrackForm, formToBody, nextCheckId, splitTags, starterTemplate, trackBody, trackProblems,
  type ChallengeForm, type TrackView,
} from '../../lib/adminUi/labs';
import { challengeProblems as serverProblems, challengeShape, trackCreateShape } from '../../lib/labs/schema';
import { parseObject } from '../../lib/adminApi/validate';
import { sameJson } from '../../lib/adminUi/forms';
import { NAV } from '../../lib/adminUi/nav';
import { runPythonChecks } from '../../lib/labs/runPython';
import type { LabKind, PythonCheck, PythonSolution } from '../../lib/labs/types';

// Open Labs slice L2 (SCP-142): the pure helpers behind the Labs admin screens. Drift guards run the same input through the server validators,
// so a form the screen calls fine is one the server accepts, and the hints the screen shows match what the server refuses.
const KINDS: LabKind[] = ['python', 'git', 'linux'];
const serverAccepts = (kind: LabKind, body: unknown): boolean => {
  try { const b = parseObject(body, challengeShape(kind)); return Object.keys(serverProblems(kind, b as never)).length === 0; } catch { return false; }
};
const pyForm = (): ChallengeForm => challengeToForm(starterTemplate('python', 'Greet'), 'python');

test.describe('Admin UI labs @unit @regression', () => {
  test('[AUI-LAB-001] the Labs screen is in the sidebar under Content', () => {
    expect(NAV.find((n) => n.href === '/admin/labs')).toMatchObject({ label: 'Labs', group: 'Content', ready: true });
  });

  test('[AUI-LAB-002] every kind\'s new-challenge template is valid for the server, has a sample and a hidden test where possible, and the form shows no problem', () => {
    for (const kind of KINDS) {
      const body = starterTemplate(kind, 'My challenge');
      expect(serverAccepts(kind, body), kind).toBe(true);
      expect(body.checks.some((c) => c.visibility === 'sample'), kind).toBe(true);
      expect(challengeProblems(challengeToForm(body, kind), kind), kind).toEqual([]);
    }
  });

  test('[AUI-LAB-003] form round trip: body -> form -> body gives the same body for every kind (nothing is lost on save)', () => {
    for (const kind of KINDS) {
      const body = { ...starterTemplate(kind, 'Round trip'), tags: ['loops', 'strings'], hints: ['first', 'second'], constraintsMd: '1 <= n <= 10', points: 25, order: 3, open: true,
        solution: kind === 'python' ? { code: 'print(1)\n', explanationMd: 'because' } : { commands: ['ls', 'pwd'], explanationMd: 'because' } };
      const again = formToBody(challengeToForm(body, kind), kind);
      expect(again.ok, kind).toBe(true);
      if (again.ok) expect(sameJson(again.body, body), kind).toBe(true);
    }
    const call = { ...starterTemplate('python', 'Call'), checks: [{ id: 'c1', name: 'add', visibility: 'sample', kind: 'call', call: 'add(1, 2)', expected: '3', setup: 'x = 1' }] } as never;
    const back = formToBody(challengeToForm(call, 'python'), 'python');
    expect(back.ok && sameJson(back.body, call)).toBe(true);
  });

  test('[AUI-LAB-004] a JSON box that does not parse is reported before anything is sent, naming the box', () => {
    const f = challengeToForm(starterTemplate('git', 'x'), 'git');
    const bad = formToBody({ ...f, starterJson: '{ nope' }, 'git');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.message).toContain('starting repository');
    const badRule = formToBody({ ...f, checks: [{ ...f.checks[0], ruleJson: '[' }] }, 'git');
    expect(!badRule.ok && badRule.message).toContain(f.checks[0].name);
  });

  test('[AUI-LAB-005] DRIFT GUARD: each problem the screen reports is also refused by the server', () => {
    const cases: Array<[string, Partial<ChallengeForm>]> = [
      ['empty title', { title: '' }], ['two-line title', { title: 'a\nb' }], ['empty question', { statementMd: '' }], ['points 0', { points: '0' }], ['points 1001', { points: '1001' }],
      ['bad tag', { tags: 'Bad Tag!' }], ['9 tags', { tags: 'a,b,c,d,e,f,g,h,i' }], ['6 hints', { hints: ['1', '2', '3', '4', '5', '6'] }], ['empty solution', { solutionCode: '' }],
      ['no tests', { checks: [] }], ['no sample', { checks: [emptyCheckRow('stdout', 't1', 'hidden')] }], ['duplicate ids', { checks: [emptyCheckRow('stdout', 't1'), emptyCheckRow('stdout', 't1')] }],
      ['git check in python', { checks: [{ ...emptyCheckRow('git-state', 't1'), ruleJson: '{"type":"head-on","branch":"main"}' }] }], ['bad test id', { checks: [emptyCheckRow('stdout', 'Bad Id')] }],
      ['empty call', { checks: [emptyCheckRow('call', 't1')] }], ['time limit 50', { timeLimitMs: '50' }],
    ];
    for (const [name, patch] of cases) {
      const f = { ...pyForm(), ...patch };
      expect(challengeProblems(f, 'python').length, `screen: ${name}`).toBeGreaterThan(0);
      const b = formToBody(f, 'python');
      expect(!b.ok || !serverAccepts('python', b.body), `server: ${name}`).toBe(true);
    }
  });

  test('[AUI-LAB-006] tags are split on commas, trimmed and lower-cased; empty ones are dropped', () => {
    expect(splitTags(' Loops, strings ,, Big O ')).toEqual(['loops', 'strings', 'big o']);
    expect(splitTags('')).toEqual([]);
  });

  test('[AUI-LAB-007] an update sends only what changed', () => {
    const before = starterTemplate('python', 'A');
    expect(challengeChanges(before, { ...before })).toEqual({});
    expect(challengeChanges(before, { ...before, title: 'B', points: 20 })).toEqual({ title: 'B', points: 20 });
    expect(Object.keys(challengeChanges(before, { ...before, checks: [...before.checks].reverse() }))).toEqual(['checks']);
    const reordered = Object.fromEntries(Object.entries(before).reverse()) as typeof before;
    expect(challengeChanges(before, reordered)).toEqual({});
  });

  test('[AUI-LAB-008] new test ids fill the first free t-number', () => {
    expect(nextCheckId([])).toBe('t1');
    expect(nextCheckId([{ id: 't1' }, { id: 't3' }])).toBe('t2');
    expect(nextCheckId([{ id: 't1' }, { id: 't2' }])).toBe('t3');
  });

  test('[AUI-LAB-009] tracks: the screen\'s hints match the server; create sends slug and kind, an update sends only changes', () => {
    const f = { ...emptyTrackForm(), slug: 'python-basics', title: 'Python basics', description: 'Start here' };
    expect(trackProblems(f, true)).toEqual([]);
    expect(parseObject(trackBody(f, true), trackCreateShape)).toMatchObject({ slug: 'python-basics', kind: 'python', order: 0 });
    for (const [name, patch] of [['bad slug', { slug: 'Bad Slug' }], ['no title', { title: '' }], ['bad course', { courseSlug: 'Not A Slug' }], ['bad order', { order: '-1' }]] as const) {
      const bad = { ...f, ...patch };
      expect(trackProblems(bad, true).length, name).toBeGreaterThan(0);
      expect(() => parseObject(trackBody(bad, true), trackCreateShape), name).toThrow();
    }
    const view: TrackView = { slug: 'python-basics', status: 'draft', version: 1, title: 'Python basics', kind: 'python', description: 'Start here', order: 0, updatedAt: '' };
    expect(trackBody({ ...f }, false, view)).toEqual({});
    expect(trackBody({ ...f, title: 'Python 101', order: '2' }, false, view)).toEqual({ title: 'Python 101', order: 2 });
  });

  test('[AUI-LAB-010] the python template\'s own solution passes its tests in the real sandbox, so "Run my solution" is green straight after Create', async () => {
    test.setTimeout(60_000);
    const t = starterTemplate('python', 'Greet');
    const r = await runPythonChecks((t.solution as PythonSolution).code, t.checks as PythonCheck[]);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.results.every((x) => x.pass)).toBe(true);
  });
});
