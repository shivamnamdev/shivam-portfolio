import { test, expect } from '@playwright/test';
import { challengePreviewNote, previewCatalog, type PreviewChallengeRow } from '../../lib/labs/preview';
import { learnerChallenge } from '../../lib/labs/learnerView';
import type { TrackRow } from '../../lib/labs/learner';
import type { ChallengeBody } from '../../lib/labs/types';

// The admin's Labs learner preview (docs/architecture/labs-import-and-preview.md section 4): which items learners see, and why not.
const body = (title: string, order = 0, extra: Partial<ChallengeBody> = {}) => ({
  title, difficulty: 'easy', tags: [], points: 10, order, open: false, statementMd: 'Q', hints: ['secret hint'], starter: { code: '' },
  solution: { code: "print('SECRET-SOLUTION')" },
  checks: [{ id: 't1', name: 'Sample', visibility: 'sample', kind: 'stdout', stdin: '', expected: 'a', compare: 'trim' }, { id: 't2', name: 'Hidden', visibility: 'hidden', kind: 'stdout', stdin: '', expected: 'HIDDEN-ANSWER', compare: 'trim' }],
  ...extra,
}) as unknown as ChallengeBody;
const ch = (slug: string, status: string, trackSlug: string, draft: ChallengeBody, published: ChallengeBody | null = null, kind = 'python'): PreviewChallengeRow => ({ slug, status, doc: { trackSlug, kind: kind as never, draft, published } });
const track = (slug: string, status: string, title: string, order = 0, kind = 'python'): TrackRow => ({ slug, status, doc: { title, kind: kind as never, order } });

test.describe('Labs learner preview @unit', () => {
  test('[LABP-UNIT-001] a challenge is live only when it and its track are published; otherwise the note says why', () => {
    const b = body('A');
    expect(challengePreviewNote('published', ch('a', 'published', 't', b, b))).toEqual({ live: true, note: null });
    expect(challengePreviewNote('published', ch('a', 'published', 't', body('A2'), b))).toEqual({ live: true, note: 'Learners see the published copy; this preview shows your newer draft.' });
    expect(challengePreviewNote('published', ch('a', 'draft', 't', b))).toEqual({ live: false, note: 'A draft: learners do not see it until it is published.' });
    expect(challengePreviewNote('published', ch('a', 'published', 't', b, null))).toMatchObject({ live: false, note: expect.stringContaining('A draft') });
    expect(challengePreviewNote('draft', ch('a', 'published', 't', b, b))).toEqual({ live: false, note: 'Its track is a draft: learners do not see it until the track is published.' });
    expect(challengePreviewNote('archived', ch('a', 'published', 't', b, b)).note).toContain('Its track is archived');
    expect(challengePreviewNote(null, ch('a', 'published', 't', b, b)).note).toContain('Its track is a draft');      // a missing track hides it too
    expect(challengePreviewNote('published', ch('a', 'archived', 't', b, b))).toEqual({ live: false, note: 'Archived: learners do not see it.' });
  });

  test('[LABP-UNIT-002] the preview lists every track and challenge in /labs order, drafts included, with each one\'s reason', () => {
    const pub = body('Two', 2);
    const out = previewCatalog(
      [track('git-t', 'draft', 'Git practice', 1, 'git'), track('py-t', 'published', 'Python practice', 0), track('empty-t', 'published', 'Empty', 3), track('old-t', 'archived', 'Old', 4), track('other', 'published', 'Other kind', 5, 'sql')],
      [ch('py-b', 'published', 'py-t', pub, pub), ch('py-a', 'draft', 'py-t', body('One', 1)), ch('py-c', 'draft', 'empty-t', body('Three')), ch('g', 'published', 'git-t', body('G'), body('G'), 'git'), ch('wrong-kind', 'draft', 'py-t', body('W'), null, 'git')],
    );
    expect(out.map((t) => t.slug)).toEqual(['py-t', 'git-t', 'empty-t', 'old-t']);                       // order, then title; unknown kinds left out
    expect(out[0]).toMatchObject({ live: true, note: null });
    expect(out[0].challenges.map((c) => [c.slug, c.live])).toEqual([['py-a', false], ['py-b', true]]); // draft order and title; a wrong-kind row is not listed
    expect(out[0].challenges[0]).toMatchObject({ title: 'One', status: 'draft', note: 'A draft: learners do not see it until it is published.' });
    expect(out[1]).toMatchObject({ live: false, note: 'A draft track: learners see none of it.' });
    expect(out[1].challenges[0]).toMatchObject({ live: false, note: expect.stringContaining('Its track is a draft') });
    expect(out[2]).toMatchObject({ live: false, note: 'No published challenge yet, so /labs does not show this track.' });
    expect(out[3]).toMatchObject({ live: false, note: 'Archived: learners see none of it.', challenges: [] });
    expect(JSON.stringify(out)).not.toMatch(/SECRET|HIDDEN-ANSWER|secret hint/);                         // titles and states only
  });

  test('[LABP-UNIT-003] the draft a preview sends is shaped like the learner answer: no hidden expected output, hints or solution', () => {
    const view = learnerChallenge('a', 't', 'python', body('A'));
    expect(JSON.stringify(view)).not.toMatch(/SECRET-SOLUTION|HIDDEN-ANSWER|secret hint/);
    expect(view.tests.map((t) => t.visibility)).toEqual(['sample', 'hidden']);
    expect(view.hintCount).toBe(1);
  });
});
