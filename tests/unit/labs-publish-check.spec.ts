import { test, expect } from '@playwright/test';
import { MAX_FAILING_NAMES, challengeView, newChallengeDoc, publishCheckOf, publishDoc } from '../../lib/adminApi/labs';
import { verifyDoc } from '../../lib/adminApi/labsStore';
import { publishCheckText } from '../../lib/adminUi/labs';
import { failingMark, previewCatalog } from '../../lib/labs/preview';
import { learnerChallenge } from '../../lib/labs/learnerView';
import type { ChallengeBody } from '../../lib/labs/types';

// Publish always publishes; the result of running the solution is kept for the admin portal and never sent to learners
// (docs/architecture/labs-publish-with-failing-tests.md, open-labs.md section 24).
const body = (solution: string, extra: Partial<ChallengeBody> = {}) => ({
  title: 'Print hi', difficulty: 'easy', tags: [], points: 10, order: 0, open: false, statementMd: 'Print hi', hints: ['h'], starter: { code: '' },
  solution: { code: solution },
  checks: [{ id: 't1', name: 'Prints hi', visibility: 'sample', kind: 'stdout', stdin: '', expected: 'hi', compare: 'trim' },
    { id: 't2', name: 'Hidden hi', visibility: 'hidden', kind: 'stdout', stdin: '', expected: 'hi', compare: 'trim' }],
  ...extra,
}) as unknown as ChallengeBody;
const AT = new Date('2026-12-08T10:00:00Z');

test.describe('Labs publish with failing tests @unit', () => {
  test('[LABPC-UNIT-001] the check keeps passed, total and the failing names (at most 10), or why the solution could not be run', () => {
    const results = Array.from({ length: 12 }, (_, i) => ({ name: `T${i}`, pass: i === 0 }));
    expect(publishCheckOf(AT, { passed: 1, total: 12, results })).toEqual({ at: '2026-12-08T10:00:00.000Z', passed: 1, total: 12, failing: results.slice(1, 1 + MAX_FAILING_NAMES).map((r) => r.name) });
    expect(publishCheckOf(AT, { passed: 2, total: 2, results: [{ name: 'a', pass: true }, { name: 'b', pass: true }] }).failing).toEqual([]);
    expect(publishCheckOf(AT, { error: 'The solution took too long to run (the limit is 20 seconds)', total: 3 })).toEqual({ at: '2026-12-08T10:00:00.000Z', passed: 0, total: 3, failing: [], error: 'The solution took too long to run (the limit is 20 seconds)' });
  });

  test('[LABPC-UNIT-002] publishing copies the draft and stores the check; the admin view shows it; the learner view never does', () => {
    const doc = newChallengeDoc('t', 'python', body("print('bye')"));
    const check = publishCheckOf(AT, { passed: 0, total: 2, results: [{ name: 'Prints hi', pass: false }, { name: 'Hidden hi', pass: false }] });
    const live = publishDoc(doc, AT, check);
    expect(live).toMatchObject({ published: doc.draft, publishedAt: AT.toISOString(), publishCheck: check });
    expect(challengeView(live).publishCheck).toEqual(check);
    expect(challengeView(doc).publishCheck).toBeNull();                                             // never published, or published before this change
    const learner = JSON.stringify(learnerChallenge('c', 't', 'python', live.published!));
    expect(learner).not.toContain('publishCheck');
    for (const key of ['"failing"', '"passed"', '"error"', '"at"']) expect(learner).not.toContain(key);
  });

  test('[LABPC-UNIT-003] the warning: none when all pass or nothing was recorded; a count with names; "not run" with the reason', () => {
    expect(publishCheckText(null)).toBeNull();
    expect(publishCheckText({ at: '', passed: 2, total: 2, failing: [] })).toBeNull();
    expect(publishCheckText({ at: '', passed: 0, total: 1, failing: ['Prints the expected output'] })).toEqual({
      mark: '⚠ 1 of 1 test fails',
      text: 'Published. 1 of 1 test fails with your solution: Prints the expected output. Learners may not be able to pass it: fix the test or the solution and publish again.',
    });
    expect(publishCheckText({ at: '', passed: 1, total: 13, failing: Array.from({ length: 10 }, (_, i) => `T${i}`) })!.text).toContain('12 of 13 tests fail with your solution: T0, T1, T2, T3, T4, T5, T6, T7, T8, T9, …. Learners may not be able to pass them');
    expect(publishCheckText({ at: '', passed: 0, total: 2, failing: [], error: 'The solution could not be run. Check that it is valid Python' })).toEqual({
      mark: '⚠ solution not run',
      text: 'Published, but the solution could not be run (The solution could not be run. Check that it is valid Python). Learners may not be able to pass its tests: fix the solution and publish again.',
    });
  });

  test('[LABPC-UNIT-004] the learner preview marks a published challenge with failing tests, not a draft or a passing one', () => {
    const failing = { at: '', passed: 0, total: 2, failing: ['Prints hi', 'Hidden hi'] };
    const row = (slug: string, status: string, publishCheck: typeof failing | null) => ({ slug, status, doc: { trackSlug: 'tr', kind: 'python' as const, draft: body('x'), published: status === 'draft' ? null : body('x'), publishCheck } });
    expect(failingMark(row('a', 'published', failing))).toBe('⚠ 2 of 2 tests fail');
    expect(failingMark(row('b', 'draft', failing))).toBeNull();                                     // a check from an earlier publish is not shown on a draft
    expect(failingMark(row('c', 'published', { ...failing, passed: 2, failing: [] }))).toBeNull();
    const list = previewCatalog([{ slug: 'tr', status: 'published', doc: { title: 'Track', kind: 'python', order: 0 } }], [row('a', 'published', failing), row('c', 'published', null)]);
    expect(list[0].challenges.map((c) => [c.slug, c.failing])).toEqual([['a', '⚠ 2 of 2 tests fail'], ['c', null]]);
  });

  test('[LABPC-UNIT-005] in the real sandbox: a failing solution gives the count Publish stores; a passing one gives no warning', async () => {
    test.setTimeout(60_000);
    const bad = await verifyDoc(newChallengeDoc('t', 'python', body("print('bye')")));
    expect(publishCheckText(publishCheckOf(AT, bad))!.mark).toBe('⚠ 2 of 2 tests fail');
    const good = await verifyDoc(newChallengeDoc('t', 'python', body("print('hi')")));
    expect(publishCheckText(publishCheckOf(AT, good))).toBeNull();
  });
});
